/**
 * Стенд разработчика: подставляет фальшивый API хоста VTTG, запускает
 * серверную проводку столов в памяти и грузит настоящую клиентскую часть
 * модуля (`src/client/main.ts`). Участники переключаются кнопками сверху —
 * так видно, что каждый видит только свою руку.
 *
 * @module dev/harness
 */

import type { Component } from 'vue';
import type { VttgModuleApi } from '../src/client/hostTypes';
import type { HostEventTarget, HostRpcContext } from '../src/server/hostTypes';

import { createApp, defineComponent, h, markRaw, ref, shallowRef } from 'vue';

import { connectTableRpc } from '../src/server/tableRpc';
import { createHostWallet } from '../src/server/wallet';
import { fakeActors, fakeWalletHost } from './fakeWorldActors';
import { MemoryRepository } from './memoryRepository';

/** Участник стенда */
interface HarnessUser {
  /** ID участника */
  id: string;
  /** Имя */
  name: string;
  /** Мастер */
  isGM: boolean;
}

/** Окно модуля на стенде */
interface HarnessModal {
  /** ID окна */
  id: string;
  /** Заголовок */
  title: string;
  /** Компонент содержимого */
  component: Component;
  /** Пропсы компонента */
  props: Record<string, unknown>;
}

/** Подписка на событие модуля */
interface HarnessListener {
  /** Имя события */
  eventName: string;
  /** Получатель */
  handler: (payload: unknown) => void;
}

/** Тик ботов и таймеров, мс — как на сервере */
const TICK_INTERVAL_MS = 400;

/** Задержка «сети», мс */
const NETWORK_DELAY_MS = 60;

const users: HarnessUser[] = [
  { id: 'user-anya', name: 'Аня', isGM: true },
  { id: 'user-boris', name: 'Борис', isGM: false },
  { id: 'user-vika', name: 'Вика', isGM: false },
];

const currentUser = ref<HarnessUser>(users[0] ?? { id: 'user-anya', name: 'Аня', isGM: true });
const modals = shallowRef<HarnessModal[]>([]);
const toolbarButtons = shallowRef<Component[]>([]);
const toasts = ref<{ id: number; text: string }[]>([]);
const handlers = new Map<string, (context: HostRpcContext, payload: unknown) => unknown>();
const listeners = new Set<HarnessListener>();

let toastCounter = 0;

/**
 * Копия данных через JSON — как при передаче по сети.
 *
 * @param value - данные
 */
function overTheWire(value: unknown): unknown {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

/**
 * Доставлено ли событие текущему участнику.
 *
 * @param target - адресаты события
 */
function isAddressedToCurrent(target: HostEventTarget): boolean {
  if (target === 'all') {
    return true;
  }

  if (target === 'gm') {
    return currentUser.value.isGM;
  }

  return target.includes(currentUser.value.id);
}

/**
 * Показывает уведомление стенда.
 *
 * @param text - текст
 */
function showToast(text: string): void {
  const id = ++toastCounter;

  toasts.value = [...toasts.value, { id, text }];
  setTimeout(() => {
    toasts.value = toasts.value.filter((toast) => toast.id !== id);
  }, 5000);
}

const connection = connectTableRpc({
  rpc: {
    handle: (method, definition) => {
      handlers.set(method, (context, payload) => {
        const parsed = definition.input.safeParse(payload);

        if (!parsed.success) {
          throw new Error('Неверные данные вызова');
        }

        return definition.handler(context, parsed.data);
      });

      return () => handlers.delete(method);
    },
    emit: (eventName, payload, options) => {
      if (!isAddressedToCurrent(options?.to ?? 'all')) {
        return;
      }

      for (const listener of listeners) {
        if (listener.eventName === eventName) {
          setTimeout(() => listener.handler(overTheWire(payload)), NETWORK_DELAY_MS);
        }
      }
    },
  },
  repository: new MemoryRepository(),
  wallet: createHostWallet(fakeWalletHost),
  resolveName: (userId) => users.find((user) => user.id === userId)?.name,
});

setInterval(() => connection.tick(), TICK_INTERVAL_MS);

/**
 * Вызывает метод «сервера» от имени текущего участника.
 *
 * @param method - имя метода
 * @param payload - данные вызова
 */
async function callRpc(method: string, payload?: unknown): Promise<unknown> {
  await new Promise((resolve) => setTimeout(resolve, NETWORK_DELAY_MS));

  const run = handlers.get(method);

  if (!run) {
    throw new Error('Метод модуля не найден');
  }

  const context = { userId: currentUser.value.id, isGM: currentUser.value.isGM };

  return overTheWire(run(context, overTheWire(payload ?? null)));
}

const api: VttgModuleApi = {
  moduleId: 'dragon-ante',
  onDispose: () => {},
  scene: {
    isGM: () => currentUser.value.isGM,
    getLoggedUserId: () => currentUser.value.id,
  },
  modals: {
    open: (options) => {
      const id = crypto.randomUUID();

      modals.value = [
        ...modals.value,
        {
          id,
          title: options.title ?? '',
          component: markRaw(options.component),
          props: options.props ?? {},
        },
      ];

      return id;
    },
    close: (modalId) => {
      modals.value = modals.value.filter((modal) => modal.id !== modalId);
    },
  },
  notifications: {
    info: (title, description) => showToast(`${title}: ${description ?? ''}`),
    warning: (title, description) => showToast(`⚠ ${title}: ${description ?? ''}`),
    error: (title, description) => showToast(`✕ ${title}: ${description ?? ''}`),
    success: (title, description) => showToast(`✓ ${title}: ${description ?? ''}`),
  },
  socket: {
    on: (eventName, handler) => {
      const listener = { eventName, handler };

      listeners.add(listener);

      return () => listeners.delete(listener);
    },
  },
  rpc: { call: callRpc },
  extensions: {
    register: (registration) => {
      toolbarButtons.value = [...toolbarButtons.value, markRaw(registration.component)];
    },
  },
};

globalThis.VTTModules = {
  register: (_moduleId, init) => {
    void init(api);
  },
};

/**
 * Переключает участника стенда.
 *
 * @param user - участник
 */
function switchUser(user: HarnessUser): void {
  currentUser.value = user;
}

/**
 * Закрывает окно модуля.
 *
 * @param modalId - ID окна
 */
function closeModal(modalId: string): void {
  api.modals.close(modalId);
}

const HarnessRoot = defineComponent({
  name: 'DragonAnteHarness',
  setup() {
    return () =>
      h('div', { style: 'display:flex;flex-direction:column;gap:10px;padding:12px;' }, [
        h('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;' }, [
          h('b', 'Стенд «Ставка трёх драконов» · участник:'),
          ...users.map((user) =>
            h(
              'button',
              {
                type: 'button',
                'data-user': user.id,
                style: `padding:5px 10px;border-radius:6px;border:1px solid #555;cursor:pointer;${
                  user.id === currentUser.value.id ? 'background:#c6a56c;color:#111;' : 'background:#1f2933;color:#e5e7eb;'
                }`,
                onClick: () => switchUser(user),
              },
              `${user.name}${user.isGM ? ' (мастер)' : ''}`,
            ),
          ),
          h('span', { 'data-sheets': '', style: 'margin-left:16px;opacity:.8;font-size:12px' }, 'Листы: ' + [...fakeActors.values()].map((actor) => `${actor.name} ${actor.system.currency.gp ?? 0} зм.`).join(', ')),
          h('span', { style: 'margin-left:16px;opacity:.7' }, 'Тулбар:'),
          ...toolbarButtons.value.map((button) => h(button)),
        ]),
        ...modals.value.map((modal) =>
          // Как окно хоста: начальная ширина 28rem, размер меняет пользователь
          h('section', { key: modal.id, style: 'border:1px solid #333;border-radius:10px;background:#111827;width:28rem;max-width:calc(100vw - 24px);resize:both;overflow:auto;padding:0 16px 16px;' }, [
            h('header', { style: 'display:flex;justify-content:space-between;padding:6px 12px;' }, [
              h('b', modal.title),
              h('button', { type: 'button', onClick: () => closeModal(modal.id) }, '✕'),
            ]),
            h(modal.component, { ...modal.props, key: currentUser.value.id }),
          ]),
        ),
        h(
          'div',
          { style: 'position:fixed;right:12px;bottom:12px;display:flex;flex-direction:column;gap:6px;' },
          toasts.value.map((toast) =>
            h('div', { key: toast.id, style: 'background:#1f2933;border:1px solid #c6a56c;padding:8px 12px;border-radius:6px;' }, toast.text),
          ),
        ),
      ]);
  },
});

await import('../src/client/main');

createApp(HarnessRoot).mount('#app');
