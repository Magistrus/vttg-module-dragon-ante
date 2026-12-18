/**
 * Типы клиентского API хоста VTTG, которыми пользуется модуль.
 *
 * Хост не публикует пакет с типами для авторов модулей, поэтому здесь
 * описана ровно та часть API модуля версии 2, которую модуль вызывает.
 * Источник правды — документация хоста («Справочник API модуля»).
 *
 * @module client/hostTypes
 */

import type { Component } from 'vue';

/** Часть API модуля, которой пользуется «Ставка трёх драконов» */
export interface VttgModuleApi {
  /** ID модуля, которому выдан API */
  readonly moduleId: string;

  /** Своё действие при выгрузке модуля */
  onDispose: (handler: () => void) => void;

  /** Сцена: чтение */
  scene: {
    /** Является ли текущий пользователь мастером */
    isGM: () => boolean;
    /** ID вошедшего участника */
    getLoggedUserId: () => string | null;
  };

  /** Модальные окна модуля; 🔒 `modals` */
  modals: {
    /** Открывает окно; возвращает его ID */
    open: (options: {
      component: Component;
      title?: string;
      props?: Record<string, unknown>;
    }) => string;
    /** Закрывает своё окно по ID */
    close: (modalId: string) => void;
  };

  /** Тост-уведомления; 🔒 `notifications` */
  notifications: {
    /** Информационное уведомление */
    info: (title: string, description?: string) => void;
    /** Предупреждение */
    warning: (title: string, description?: string) => void;
    /** Ошибка */
    error: (title: string, description?: string) => void;
    /** Успех */
    success: (title: string, description?: string) => void;
  };

  /** События модуля между клиентами и от сервера; 🔒 `socket` */
  socket: {
    /** Подписка на событие; возвращает отписку */
    on: (eventName: string, handler: (payload: unknown) => void) => () => void;
  };

  /** Вызов серверной части модуля */
  rpc: {
    /** Вызывает метод сервера и ждёт ответа */
    call: (
      method: string,
      payload?: unknown,
      options?: { timeoutMs?: number },
    ) => Promise<unknown>;
  };

  /** UI-расширения (слоты хоста) */
  extensions: {
    /** Регистрирует компонент в слоте */
    register: (registration: {
      slotName: string;
      component: Component;
      order?: number;
      label?: string;
    }) => void;
  };
}

declare global {
  /** Точка регистрации модулей, которую создаёт хост */
  // eslint-disable-next-line vars-on-top, no-var
  var VTTModules: {
    /** Регистрирует модуль по его ID */
    register: (
      moduleId: string,
      initFn: (api: VttgModuleApi) => void | Promise<void>,
    ) => void;
  };
}
