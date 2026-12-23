import { invoke } from '@tauri-apps/api/core';

import { CHOICES } from '../../../application/gateway/shell.ts';
import type { Choices, Chosen } from '../../../application/gateway/shell.ts';

/** The choices as the process answers them, each on or off by its name; an answer that lacks one is none. */
export function chosenOf(said: unknown): Chosen | undefined {
    const read: object = typeof said === 'object' && said !== null ? said : {};
    const [icon, ended, need] = CHOICES.map((name): unknown => Reflect.get(read, name));
    return typeof icon === 'boolean' && typeof ended === 'boolean' && typeof need === 'boolean'
        ? { 'act-ended': ended, 'menu-bar': icon, need }
        : undefined;
}

async function told(command: string, input?: Readonly<Record<string, unknown>>) {
    try {
        return chosenOf(await invoke(command, input));
    } catch {
        return chosenOf(null);
    }
}

/** What the owner chose of the app itself, kept by its process (`native/src/chosen.rs`). */
export const choices: Choices = {
    choose: async (name, on) => await told('chosen_set', { name, shown: on }),
    read: async () => await told('chosen_read'),
};
