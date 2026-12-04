import { invoke } from '@tauri-apps/api/core';

import type { Mac, Shell } from '../../../application/gateway/shell.ts';
import type { Work } from '../../../application/gateway/work.ts';

// value: the one key the desktop writes in what its own webview keeps.
const KEPT = 'spwn.desktop';

// invariant: outside the process of the desktop nothing answers the shell, and the window is already on screen:
// invariant: a refused `window_ready` is nothing to say.
async function ready(): Promise<void> {
    try {
        await invoke('window_ready');
    } catch {
        return;
    }
}

// invariant: the one call of the window that has macOS ask the owner whether the app may post notifications; outside
// invariant: the process of the desktop nothing answers it, and nothing is asked.
async function allow(): Promise<void> {
    try {
        await invoke('notices_allow');
    } catch {
        return;
    }
}

/**
 * What the process of the desktop says of its launch, as `window_asked` answers it: whether it is a build of
 * development, the words it was started with, after its own name, and, when its bundle starts no engine for a reason
 * the owner can mend, that reason, `unplaced`. An answer of any other shape is a release that asks for nothing.
 */
export function launchOf(said: unknown): {
    readonly dev: boolean;
    readonly unplaced?: string;
    readonly words: string[];
} {
    const launch: object = typeof said === 'object' && said !== null ? said : {};
    const words: unknown = Reflect.get(launch, 'words');
    const unplaced: unknown = Reflect.get(launch, 'unplaced');
    return {
        dev: Reflect.get(launch, 'dev') === true,
        ...(typeof unplaced === 'string' && unplaced !== '' ? { unplaced } : {}),
        words: Array.isArray(words)
            ? words.filter((word): word is string => typeof word === 'string')
            : [],
    };
}

/** What the process of the desktop says of its launch; outside that process nothing answers, and it is `launchOf` none. */
export async function asked(): Promise<{
    readonly dev: boolean;
    readonly unplaced?: string;
    readonly words: string[];
}> {
    try {
        return launchOf(await invoke('window_asked'));
    } catch {
        return launchOf(undefined);
    }
}

/**
 * This Mac as `window_mac` answers it, `{ arm64, free }`: its chip, and the bytes free on the disk of its home; an
 * answer of any other shape is none.
 */
export function macOf(said: unknown): Mac | undefined {
    const read: object = typeof said === 'object' && said !== null ? said : {};
    const arm64: unknown = Reflect.get(read, 'arm64');
    const free: unknown = Reflect.get(read, 'free');
    return typeof arm64 === 'boolean' && typeof free === 'number' && free >= 0
        ? { chip: arm64 ? 'apple' : 'other', free }
        : undefined;
}

/**
 * What the process of the desktop reads of this Mac. Outside that process nothing answers, and an answer that cannot
 * be read is none: the Guide then says it was not read.
 */
export async function measured(): Promise<Mac | undefined> {
    try {
        return macOf(await invoke('window_mac'));
    } catch {
        return undefined;
    }
}

// invariant: a webview that refuses to keep anything keeps nothing, and the desktop opens as at first.
function keep(text: string): void {
    try {
        globalThis.localStorage.setItem(KEPT, text);
    } catch {
        return;
    }
}

function kept(): string | undefined {
    try {
        return globalThis.localStorage.getItem(KEPT) ?? undefined;
    } catch {
        return undefined;
    }
}

/**
 * The shell of macOS: the process of the desktop shows its window once the page has drawn, and what the desktop
 * keeps is one text its own webview holds; `allow` reaches the process's one ask of the notifications; `mac` is what
 * the process read of this Mac at the launch, if anything. What it asks of the process is begun in the `work` the
 * desktop holds.
 */
export function macosShell(work: Work, mac?: Mac): Shell {
    return {
        ...(mac === undefined ? {} : { mac }),
        allow: () => {
            work.begin(allow);
        },
        drawn: () => {
            work.begin(ready);
        },
        keep,
        kept,
        system: 'macos',
    };
}
