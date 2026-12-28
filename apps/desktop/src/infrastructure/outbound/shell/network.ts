import { invoke } from '@tauri-apps/api/core';

import type { Known, Network, Reached } from '../../../application/gateway/shell.ts';
import type { Work } from '../../../application/gateway/work.ts';
import { keep, kept } from './stored.ts';
import type { Store } from './stored.ts';

// value: the words an ask of Local Network is shown in, and with `held` the words the process says it in
// value: (`native/src/reach.rs`).
export const REACHED = ['allowed', 'not-yet', 'refused-or-unreachable'] as const;
export const ASKED = [...REACHED, 'held'] as const;

// value: what one ask found: `held`, macOS held it once the owner had the time of its prompt, which a page says as a
// value: refusal or no network, and which alone the next launch is told of.
export type Asked = 'held' | Reached;

// value: an ask of Local Network as `window_local_network_ask` answers it: a word the window knows, any other not read.
export function reachedOf(said: unknown): Asked {
    return ASKED.find((known) => known === said) ?? 'unread';
}

// invariant: each call asks once, from the process of the app, which macOS holds the grant of, and hands it only whether
// invariant: an earlier launch was held; outside that process nothing answers, and nothing was read.
async function reached(earlier: boolean): Promise<Asked> {
    try {
        return reachedOf(await invoke('window_local_network_ask', { earlier }));
    } catch {
        return 'unread';
    }
}

// invariant: outside the process of the desktop nothing opens System Settings.
async function paned(): Promise<void> {
    try {
        await invoke('window_local_network_open');
    } catch {
        return;
    }
}

/** Where what an ask found is kept between two launches: one text, the version that asks, and the clock it is dated by. */
export type Memory = {
    readonly now: () => number;
    readonly read: () => string | undefined;
    readonly version?: string;
    readonly write: (text: string) => void;
};

// value: the one word an earlier version kept, once an ask was allowed: it says neither when nor by which version.
const CHECKED = 'checked';

type Held = Known & { readonly by?: string; readonly held: boolean };

const shownOf = (found: Asked): Reached => (found === 'held' ? 'refused-or-unreachable' : found);

// invariant: a text no version wrote says nothing was ever found.
function heldOf(text: string | undefined): Held | undefined {
    if (text === CHECKED) {
        return { found: 'allowed', held: false };
    }
    try {
        const said: unknown = JSON.parse(text ?? '');
        if (typeof said !== 'object' || said === null) {
            return undefined;
        }
        const found = reachedOf(Reflect.get(said, 'found'));
        const at: unknown = Reflect.get(said, 'at');
        const by: unknown = Reflect.get(said, 'by');
        return found === 'unread'
            ? undefined
            : {
                  ...(typeof at === 'number' ? { at } : {}),
                  ...(typeof by === 'string' ? { by } : {}),
                  found: shownOf(found),
                  held: found === 'held',
              };
    } catch {
        return undefined;
    }
}

// invariant: one ask is in flight at a time: a press, a page and a return to the front that ask while one waits for
// invariant: the owner's answer all hear that one; what it found is kept as the last, untried before any. What an
// invariant: earlier launch found is `known`, never taken as an answer of this one, and only until this one has its own.
// invariant: The app asks again by itself only where this same version was let through, since macOS then has no prompt
// invariant: left to show; an update, a refusal and a prompt left unanswered wait for the owner's press.
// invariant: An ask is told that an earlier launch was held, whatever its version: macOS then has no prompt to wait for.
// invariant: One left with the prompt up, or on a Mac with no network, was not: this one waits for the owner in full.
export function networkOf(
    ask: (earlier: boolean) => Promise<Asked>,
    open: () => void,
    memory?: Memory,
): Network {
    let known = heldOf(memory?.read());
    const silent = known?.found === 'allowed' && known.by !== undefined;
    let last: Reached = silent && known?.by === memory?.version ? 'not-yet' : 'untried';
    let flying: Promise<Reached> | undefined;
    const landed = async (): Promise<Reached> => {
        try {
            const found = await ask(known?.held === true);
            last = shownOf(found);
            if (last !== 'unread' && last !== 'untried') {
                known = undefined;
                memory?.write(JSON.stringify({ at: memory.now(), by: memory.version, found }));
            }
        } finally {
            flying = undefined;
        }
        return last;
    };
    return {
        known: () =>
            known === undefined
                ? undefined
                : { ...(known.at === undefined ? {} : { at: known.at }), found: known.found },
        last: () => last,
        open,
        reach: async () => {
            flying ??= landed();
            return await flying;
        },
    };
}

/** Local Network as the process of macOS asks it, begun in `work`; what it found is kept in `store` under `key`. */
export function networkIn(
    work: Work,
    store: Store,
    at: { readonly key: string; readonly version: string | undefined },
): Network {
    const { key, version } = at;
    return networkOf(
        reached,
        () => {
            work.begin(paned);
        },
        {
            now: () => Date.now(),
            read: () => kept(store, key),
            ...(version === undefined ? {} : { version }),
            write: (text) => {
                keep(store, key, text);
            },
        },
    );
}
