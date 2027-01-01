import { invoke } from '@tauri-apps/api/core';

import { named } from '../../../application/fleet/folders.ts';
import type { Unheard } from '../../../application/fleet/unheard.ts';
import { named as appNamed } from '../../../application/gateway/shell.ts';
import type { FolderOpened } from '../../../application/gateway/shell.ts';
import { causeOf } from '../engine/fleet/folders.ts';
import refusals from '../engine/fleet/refusals.generated.json' with { type: 'json' };
import { refusedOf } from '../engine/refused.ts';
import { refusalOf } from './login.ts';

const held = (value: unknown, key: string): unknown =>
    typeof value === 'object' && value !== null ? Reflect.get(value, key) : undefined;

const textIn = (value: unknown, key: string): string | undefined => {
    const text = held(value, key);
    return typeof text === 'string' && text !== '' ? text : undefined;
};

const SETTINGS = 'System Settings, under Privacy & Security, Files & Folders';
const SHARING = 'In Finder, choose File, Get Info, and under Sharing & Permissions';

// value: what keeps the folder chosen from opening, in the window's words, then the way out; `other` is said in the
// value: engine's own.
const WHY: Readonly<Record<Exclude<Unheard['kind'], 'other'>, string>> = {
    another:
        'This folder, or something in it, belongs to another user. Copy it to have one of your own, then open the copy.',
    closed: 'Spwn never opens a whole disk, your home itself or a folder that holds its own data. Choose another folder.',
    file: 'This is a file. Choose the folder it is in.',
    link: 'This is a link to a folder. Choose the folder itself.',
    macos: `macOS does not let Spwn read this folder. Allow Spwn in ${SETTINGS}, then open the folder again.`,
    missing: 'This folder is no longer there. Choose it where it is now.',
    moved: 'This folder moved while it was being opened. Choose it again.',
    others: `Other people can change this folder, so Spwn does not open it. ${SHARING} give everyone but you Read only, for the folder and the items in it, then open it again.`,
    rights: `You do not have the right to read this folder. ${SHARING} give yourself Read only, then open it again.`,
};

// value: the refusals of `sources.open` a person can act on in the window, each from what the engine says it is about,
// value: then from the words of its cause (packages/primitives/library/contract/modes.ts); any other is said in the
// value: engine's own sentence.
function whyOf(failure: unknown): string | undefined {
    const [code, when] = [textIn(failure, 'code'), textIn(failure, 'when')];
    const about = textIn(failure, 'subject') ?? '';
    const cause = textIn(failure, 'said') ?? about;
    if (code === refusals.folderTaken) {
        return / is open as \S+$/u.test(about)
            ? 'This folder is already open.'
            : 'Your own folder is always open.';
    }
    if (code === refusals.folderRefused) {
        return 'Choose another folder. Spwn opens any folder of yours, on another disk too, but not your home itself, a whole disk or a folder that holds the data of Spwn.';
    }
    if (code === refusals.folderUnwritable) {
        return 'The name of this folder, or of one around it, holds a tab, a new line or another character Spwn cannot keep. Rename it, then open it again.';
    }
    const { kind } = causeOf(cause);
    if (kind !== 'other') {
        return WHY[kind];
    }
    return when === undefined
        ? undefined
        : refusedOf({ when, ...(cause === '' ? {} : { subject: cause }) }).why;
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
    const path = textIn(held(line, 'answer'), 'path');
    return path === undefined
        ? {
              state: 'refused',
              why: appNamed(
                  whyOf(held(line, 'failure')) ?? 'Spwn could not tell whether the folder opened',
                  app,
              ),
          }
        : { name: named(path), state: 'opened' };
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
