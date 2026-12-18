/**
 * Типы серверного API хоста VTTG, которыми пользуется модуль.
 *
 * Хост не публикует пакет с типами для серверной части модулей, поэтому здесь
 * описана ровно та часть `ModuleAPI` (ядро `core/baseModule.ts` хоста),
 * которую модуль вызывает. Источник правды — документация хоста
 * («Вызов серверной части (RPC)»).
 *
 * @module server/hostTypes
 */

/** Кто вызвал метод модуля */
export interface HostRpcContext {
  /** ID вошедшего участника */
  userId: string;
  /** Участник — мастер */
  isGM: boolean;
}

/** Результат проверки входа: подходит `safeParse` любой версии Zod */
export type HostParseResult<Input> =
  | { success: true; data: Input }
  | { success: false };

/** Схема входа метода */
export interface HostInputSchema<Input> {
  /** Проверяет данные вызова */
  safeParse: (value: unknown) => HostParseResult<Input>;
}

/** Объявление метода модуля */
export interface HostRpcMethodDefinition<Input> {
  /** Кто вправе вызвать: любой участник или только мастер */
  access?: 'player' | 'gm';
  /** Схема входа — обязательна */
  input: HostInputSchema<Input>;
  /** Обработчик; результат уходит клиенту как JSON */
  handler: (context: HostRpcContext, input: Input) => unknown;
}

/** Кому доставить событие модуля */
export type HostEventTarget = 'all' | 'gm' | string[];

/** Участник мира на сервере */
export interface HostUser {
  /** ID участника */
  id: string;
  /** Имя участника */
  username: string;
  /** Роль: `admin` — мастер */
  role: string;
}

/** Часть серверного API модуля, которой пользуется «Ставка трёх драконов» */
export interface HostModuleApi {
  /** Методы и события модуля, уже привязанные к его id */
  rpc: {
    /** Объявляет метод; возвращает функцию снятия */
    handle: <Input>(
      method: string,
      definition: HostRpcMethodDefinition<Input>,
    ) => () => void;
    /** Отправляет событие клиентской части модуля */
    emit: (
      eventName: string,
      payload?: unknown,
      options?: { to?: HostEventTarget },
    ) => void;
  };
  /** Чтение состояния мира */
  state: {
    /** Папка мира на диске */
    getWorldFolderPath: () => string;
    /** Участник мира по id */
    findUser: (userId: string) => HostUser | undefined;
  };
}
