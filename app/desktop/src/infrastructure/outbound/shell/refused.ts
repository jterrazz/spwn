import { invoke } from '@tauri-apps/api/core';

import { product } from '../../../application/gateway/shell.ts';
import type { Freshened, Refusal } from '../../../application/gateway/shell.ts';

/**
 * A refusal as `window_refused` answers it, `{ said, fresh }`: words that are no text or say nothing are none, and a
 * fresh memory repairs it only where the process says `true`.
 */
export function refusalOf(answered: unknown): Refusal | undefined {
    const said: unknown =
        typeof answered === 'object' && answered !== null
            ? Reflect.get(answered, 'said')
            : undefined;
    const repaired: unknown =
        typeof answered === 'object' && answered !== null
            ? Reflect.get(answered, 'fresh')
            : undefined;
    if (typeof said !== 'string' || said.trim() === '') {
        return undefined;
    }
    return repaired === true ? { fresh: true, said } : { said };
}

// invariant: the refusal is read again each time no engine answers; an answer that is no refusal, or a process that
// invariant: does not answer, is none.
export async function refused(): Promise<Refusal | undefined> {
    try {
        return refusalOf(await invoke('window_refused'));
    } catch {
        return undefined;
    }
}

/** What the process answered the owner's yes to a fresh memory: the name the memory took, or why nothing moved. */
export function freshenedOf(answered: unknown, error?: unknown, app: string = product): Freshened {
    if (typeof answered === 'string' && answered !== '') {
        return { aside: answered, state: 'aside' };
    }
    return {
        state: 'refused',
        why:
            typeof error === 'string' && error !== ''
                ? error
                : `${app} did not answer: it may be closing`,
    };
}

// invariant: the yes is carried to the process, which alone moves the memory and starts the engine again; the window
// invariant: names no file and moves nothing.
export async function fresh(app: string = product): Promise<Freshened> {
    try {
        return freshenedOf(
            await invoke('window_fresh_memory', { confirmed: true }),
            undefined,
            app,
        );
    } catch (error) {
        return freshenedOf(undefined, error, app);
    }
}
