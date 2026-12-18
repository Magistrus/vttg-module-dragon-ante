/**
 * Хранилище столов мира: держит партии в памяти и сохраняет их файлом JSON
 * в папке мира, чтобы стол переживал перезапуск мира.
 *
 * Файл лежит вне папки модуля (`<мир>/module-data/dragon-ante/tables.json`):
 * хост фиксирует хэш файлов модуля, и данные партий внутри него ломали бы пин.
 *
 * @module server/tableStore
 */

import type { Game } from '../engine/engine';

import fs from 'node:fs';
import path from 'node:path';

import { z } from 'zod';

/** Папка данных модуля относительно папки мира */
const DATA_FOLDER = path.join('module-data', 'dragon-ante');

/** Имя файла со столами */
const TABLES_FILE_NAME = 'tables.json';

/** Задержка записи на диск после изменения, мс: склеивает частые ходы ботов */
const SAVE_DELAY_MS = 400;

/** Сколько записей истории хранить у стола */
const STORED_LOG_LIMIT = 400;

/** Версия формата файла */
const FILE_VERSION = 1;

/** Ставки стола из кошельков листов персонажей */
export interface TableWallet {
  /** Привязанные листы: ID участника → лист */
  seats: Record<string, { actorId: string; actorName: string }>;
  /** Взнос с каждого листа, снятый при старте; `null` — ещё не снимали */
  buyIn: number | null;
  /** Склады возвращены на листы */
  settled: boolean;
  /** Что зачислено на листы после партии */
  payouts: { userId: string; actorName: string; amount: number; delivered: boolean }[];
}

/** Сохранённый стол */
export interface StoredTable {
  /** Состояние партии движка */
  game: Game;
  /** Когда стол создан, мс */
  createdAt: number;
  /** Когда стол последний раз менялся, мс */
  updatedAt: number;
  /** Ставки из кошельков листов; нет — обычный стол */
  wallet?: TableWallet;
}

/** Ставки стола в файле */
const walletSchema = z.object({
  seats: z.record(z.string(), z.object({ actorId: z.string(), actorName: z.string() })),
  buyIn: z.number().nullable(),
  settled: z.boolean(),
  payouts: z.array(
    z.object({
      userId: z.string(),
      actorName: z.string(),
      amount: z.number(),
      delivered: z.boolean(),
    }),
  ),
}) satisfies z.ZodType<TableWallet>;

/**
 * Схема файла. Партия — внутреннее состояние движка, которое пишет только
 * сам модуль, поэтому здесь проверяется лишь каркас, без разбора полей игры.
 */
const storedFileSchema = z.object({
  version: z.literal(FILE_VERSION),
  tables: z.array(
    z.object({
      createdAt: z.number(),
      updatedAt: z.number(),
      game: z
        .object({ code: z.string().min(1), players: z.array(z.unknown()) })
        .passthrough(),
      wallet: walletSchema.optional(),
    }),
  ),
});

/**
 * Проверяет, что объект из файла — сохранённая партия движка.
 *
 * @param value - объект партии из файла (каркас уже проверен схемой)
 * @returns тот же объект как партия
 */
function isStoredGame(value: { code: string }): value is Game {
  return typeof value.code === 'string';
}

/** Хранилище столов, с которым работает логика столов */
export interface TableRepository {
  /** Стол по коду */
  get: (tableId: string) => StoredTable | undefined;
  /** Все столы */
  list: () => StoredTable[];
  /** Занят ли код стола */
  has: (tableId: string) => boolean;
  /** Добавляет новый стол */
  add: (game: Game, wallet?: TableWallet) => void;
  /** Отмечает стол изменённым и поднимает ревизию */
  touch: (tableId: string) => void;
  /** Удаляет стол */
  remove: (tableId: string) => void;
}

/** Столы мира в памяти с отложенной записью на диск */
export class TableStore implements TableRepository {
  private readonly tables = new Map<string, StoredTable>();

  private readonly filePath: string;

  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * @param worldFolderPath - папка мира на диске
   */
  constructor(worldFolderPath: string) {
    this.filePath = path.join(worldFolderPath, DATA_FOLDER, TABLES_FILE_NAME);
  }

  /** Читает столы с диска; битый файл откладывается в сторону, а не теряется. */
  load(): void {
    if (!fs.existsSync(this.filePath)) {
      return;
    }

    try {
      const raw: unknown = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      const parsed = storedFileSchema.safeParse(raw);

      if (!parsed.success) {
        throw new Error('неверный формат файла столов');
      }

      for (const entry of parsed.data.tables) {
        if (isStoredGame(entry.game)) {
          this.tables.set(entry.game.code, {
            game: entry.game,
            createdAt: entry.createdAt,
            updatedAt: entry.updatedAt,
            wallet: entry.wallet,
          });
        }
      }
    } catch (error) {
      const backupPath = `${this.filePath}.broken-${Date.now()}`;

      fs.renameSync(this.filePath, backupPath);
      console.error(
        `[dragon-ante] Файл столов не прочитан (${String(error)}), сохранён как ${backupPath}`,
      );
    }
  }

  /**
   * Стол по коду.
   *
   * @param tableId - код стола
   * @returns стол или `undefined`
   */
  get(tableId: string): StoredTable | undefined {
    return this.tables.get(tableId);
  }

  /** Все столы мира. */
  list(): StoredTable[] {
    return [...this.tables.values()];
  }

  /**
   * Проверяет, занят ли код стола.
   *
   * @param tableId - код стола
   */
  has(tableId: string): boolean {
    return this.tables.has(tableId);
  }

  /**
   * Добавляет новый стол.
   *
   * @param game - партия движка
   */
  add(game: Game, wallet?: TableWallet): void {
    const now = Date.now();

    this.tables.set(game.code, { game, createdAt: now, updatedAt: now, wallet });
    this.scheduleSave();
  }

  /**
   * Отмечает стол изменённым: поднимает ревизию и откладывает запись.
   *
   * @param tableId - код стола
   */
  touch(tableId: string): void {
    const table = this.tables.get(tableId);

    if (!table) {
      return;
    }

    table.game.revision += 1;
    table.updatedAt = Date.now();

    if (table.game.log.length > STORED_LOG_LIMIT) {
      table.game.log = table.game.log.slice(-STORED_LOG_LIMIT);
    }

    this.scheduleSave();
  }

  /**
   * Удаляет стол.
   *
   * @param tableId - код стола
   */
  remove(tableId: string): void {
    if (this.tables.delete(tableId)) {
      this.scheduleSave();
    }
  }

  /** Сразу записывает несохранённые изменения (при остановке мира). */
  flush(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
      this.writeNow();
    }
  }

  private scheduleSave(): void {
    if (this.saveTimer) {
      return;
    }

    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.writeNow();
    }, SAVE_DELAY_MS);
  }

  /** Пишет файл атомарно: во временный файл, затем переименование. */
  private writeNow(): void {
    const payload = {
      version: FILE_VERSION,
      tables: this.list(),
    };

    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });

      const temporaryPath = `${this.filePath}.tmp`;

      fs.writeFileSync(temporaryPath, JSON.stringify(payload));
      fs.renameSync(temporaryPath, this.filePath);
    } catch (error) {
      console.error('[dragon-ante] Не удалось сохранить столы:', error);
    }
  }
}
