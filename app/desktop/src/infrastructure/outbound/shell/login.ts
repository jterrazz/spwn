import { invoke } from '@tauri-apps/api/core';

import { product } from '../../../application/gateway/shell.ts';
import type { Granting, Switched } from '../../../application/gateway/shell.ts';

// value: the words `login_show` answers a press in (`native/src/login.rs`, `Read`), each as the window says it.
const SWITCHED: Readonly<Record<string, Granting>> = {
    approval: 'denied',
    hidden: 'not-asked',
    shown: 'granted',
    unsupported: 'unavailable',
};

/**
 * A press of Open at login as `login_show` answers it, `{ kind }`: a word the window knows is the state macOS then
 * holds, and any other answer is switched with its state not read.
 */
export function switchedOf(said: unknown): Switched {
    const read: object = typeof said === 'object' && said !== null ? said : {};
    const kind: unknown = Reflect.get(read, 'kind');
    const held = typeof kind === 'string' ? SWITCHED[kind] : undefined;
    return { login: held ?? 'unread', state: 'switched' };
}

/**
 * A press the process refused, in macOS's words, the refusal's `message`, or in the process's own; anything else
 * says the process of the app named `app` did not answer.
 */
export function refusalOf(error: unknown, app: string = product): string {
    const message: unknown =
        typeof error === 'object' && error !== null ? Reflect.get(error, 'message') : error;
    return typeof message === 'string' && message !== ''
        ? message
        : `${app} did not answer: it may be closing`;
}

/**
 * The switch Open at login, pressed: the process registers the app's login item, or unregisters it, and answers
 * what macOS then holds. Outside that process nothing answers, and the press is refused in the name of the app.
 */
export async function login(on: boolean, app: string = product): Promise<Switched> {
    try {
        return switchedOf(await invoke('login_show', { shown: on }));
    } catch (error) {
        return { state: 'refused', why: refusalOf(error, app) };
    }
}
