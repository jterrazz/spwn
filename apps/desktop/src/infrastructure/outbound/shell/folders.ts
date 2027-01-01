import { invoke } from '@tauri-apps/api/core';

import type { FolderOpened } from '../../../application/gateway/shell.ts';
import { refusedOf } from '../engine/refused.ts';
import { refusalOf } from './login.ts';

const held = (value: unknown, key: string): unknown =>
    typeof value === 'object' && value !== null ? Reflect.get(value, key) : undefined;

const textIn = (value: unknown, key: string): string | undefined => {
    const text = held(value, key);
    return typeof text === 'string' && text !== '' ? text : undefined;
};

// value: the refusals of `sources.open` a person can act on in the window, each from what the engine says it is about
// value: (packages/primitives/library/contract/modes.ts); any other is said in the engine's own sentence.
function whyOf(failure: unknown): string | undefined {
    const [code, when] = [textIn(failure, 'code'), textIn(failure, 'when')];
    const about = textIn(failure, 'subject') ?? '';
    if (code === 'library.taken') {
        const twin = / is open as (?<name>\S+)$/u.exec(about)?.groups?.name;
        return twin === undefined
            ? about.includes(' ')
                ? 'Your own folder is always open.'
                : `Another folder is open as ${about}. Close it first, or rename one of the two.`
            : `This folder is already open, as ${twin}.`;
    }
    if (code === 'library.folder-refused') {
        return 'Choose a folder inside your home. Your home itself, the whole disk and the data of Spwn cannot be opened.';
    }
    if (code === 'library.unreadable' && about.includes('macOS does not let')) {
        return 'macOS does not let Spwn read this folder. Allow it in System Settings, under Privacy & Security, Files & Folders, then open the folder again.';
    }
    return when === undefined
        ? undefined
        : refusedOf({ when, ...(about === '' ? {} : { subject: about }) }).why;
}

/**
 * What the process answered a press of Open folder: none when the owner chose nothing, else the line the engine ended
 * `sources.open` with, its answer or its failure.
 */
export function openedOf(said: unknown, app: string): FolderOpened {
    if (said === null) {
        return { state: 'cancelled' };
    }
    let line: unknown;
    try {
        line = typeof said === 'string' ? JSON.parse(said) : undefined;
    } catch {
        line = undefined;
    }
    const name = textIn(held(line, 'answer'), 'name');
    return name === undefined
        ? {
              state: 'refused',
              why:
                  whyOf(held(line, 'failure')) ?? `${app} could not tell whether the folder opened`,
          }
        : { name, state: 'opened' };
}

/**
 * Open folder, pressed: the process shows macOS's own panel, and has the engine open the folder the owner chose there.
 * The window hands no path, and hears what became of it.
 */
export async function openFolder(app: string): Promise<FolderOpened> {
    try {
        return openedOf(await invoke('folders_open'), app);
    } catch (error) {
        return { state: 'refused', why: refusalOf(error, app) };
    }
}
