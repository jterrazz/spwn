import { invoke } from '@tauri-apps/api/core';

import type {
    Granted,
    Granting,
    Mac,
    Network,
    Permission,
    Reached,
    Shell,
} from '../../../application/gateway/shell.ts';
import type { Work } from '../../../application/gateway/work.ts';
import { choices } from './chosen.ts';
import { login } from './login.ts';
import { machineOf } from './machine.ts';
import { quitIn } from './quitting.ts';
import { fresh, refused } from './refused.ts';

// value: the one key the desktop writes in what its own webview keeps, before the HOME it is kept under.
const KEPT = 'spwn.desktop';

/** What the process of the desktop says of its launch. */
export type Launched = {
    readonly app?: string;
    readonly dev: boolean;
    readonly home?: string;
    readonly unplaced?: string;
    readonly version?: string;
    readonly words: string[];
};

/** Where the shell of a launch stands: the name of its app, the HOME it runs with, and this Mac as it was read. */
export type Placed = Pick<Launched, 'home' | 'version'> & {
    readonly app: string;
    readonly mac?: Mac;
};

// invariant: outside the process of the desktop nothing answers the shell, and the window is already on screen:
// invariant: a refused `window_ready` is nothing to say.
async function ready(): Promise<void> {
    try {
        await invoke('window_ready', { seen: null, stats: null });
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
 * the owner can mend, that reason, `unplaced`; the HOME it runs with, `home`, read only as a path from the root; and
 * the name of its app, `app`, Tauri's product name, which its channel's build gives it, and its `version`. An answer
 * of any other shape is a release that asks for nothing.
 */
export function launchOf(said: unknown): Launched {
    const launch: object = typeof said === 'object' && said !== null ? said : {};
    const words: unknown = Reflect.get(launch, 'words');
    const unplaced: unknown = Reflect.get(launch, 'unplaced');
    const home: unknown = Reflect.get(launch, 'home');
    const app: unknown = Reflect.get(launch, 'app');
    const version: unknown = Reflect.get(launch, 'version');
    return {
        ...(typeof app === 'string' && app !== '' ? { app } : {}),
        dev: Reflect.get(launch, 'dev') === true,
        ...(typeof home === 'string' && home.startsWith('/') ? { home } : {}),
        ...(typeof unplaced === 'string' && unplaced !== '' ? { unplaced } : {}),
        ...(typeof version === 'string' && version !== '' ? { version } : {}),
        words: Array.isArray(words)
            ? words.filter((word): word is string => typeof word === 'string')
            : [],
    };
}

/** What the process of the desktop says of its launch; outside that process nothing answers, and it is `launchOf` none. */
export async function asked(): Promise<Launched> {
    try {
        return launchOf(await invoke('window_asked'));
    } catch {
        return launchOf(undefined);
    }
}

/**
 * This Mac as `window_mac` answers it, `{ arm64, free, name }`: its chip, the bytes free on the disk of its home, and
 * the name macOS says of it, left out where it is no words; an answer of any other shape is none.
 */
export function macOf(said: unknown): Mac | undefined {
    const read: object = typeof said === 'object' && said !== null ? said : {};
    const arm64: unknown = Reflect.get(read, 'arm64');
    const free: unknown = Reflect.get(read, 'free');
    const name: unknown = Reflect.get(read, 'name');
    return typeof arm64 === 'boolean' && typeof free === 'number' && free >= 0
        ? {
              chip: arm64 ? 'apple' : 'other',
              free,
              ...(typeof name === 'string' && name !== '' ? { name } : {}),
          }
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

// value: the permissions the process reads, by the name it answers each under, and the words it says a state in.
const PERMISSIONS = ['login', 'notifications', 'touch-id'] as const;
const GRANTINGS = ['denied', 'granted', 'not-asked', 'unavailable'] as const;

/**
 * The permissions as `window_permissions` answers them, an object of a state by name: each word the window knows is
 * kept, any other, and a permission it does not name, is not read. An answer that is no object is none.
 */
export function permissionsOf(said: unknown): Granted | undefined {
    if (typeof said !== 'object' || said === null) {
        return undefined;
    }
    const read = (name: Permission): Granting => {
        const word: unknown = Reflect.get(said, name);
        return GRANTINGS.find((known) => known === word) ?? 'unread';
    };
    return {
        login: read(PERMISSIONS[0]),
        notifications: read(PERMISSIONS[1]),
        'touch-id': read(PERMISSIONS[2]),
    };
}

// invariant: macOS is read again at each call, so a grant given since, in System Settings or by its prompt, is seen;
// invariant: outside the process of the desktop nothing answers, and nothing is read.
async function permitted(): Promise<Granted | undefined> {
    try {
        return permissionsOf(await invoke('window_permissions'));
    } catch {
        return undefined;
    }
}

// value: the words the process says an ask of Local Network in (`native/src/reach.rs`).
export const REACHED = ['allowed', 'not-yet', 'refused-or-unreachable'] as const;

// value: an ask of Local Network as `window_local_network_ask` answers it: a word the window knows, any other not read.
export function reachedOf(said: unknown): Reached {
    return REACHED.find((known) => known === said) ?? 'unread';
}

// invariant: each call asks once, from the process of the app, which macOS holds the grant of, and hands it nothing;
// invariant: outside that process nothing answers, and nothing was read.
async function reached(): Promise<Reached> {
    try {
        return reachedOf(await invoke('window_local_network_ask'));
    } catch {
        return 'unread';
    }
}

// invariant: one ask is in flight at a time: a press, a page and a return to the front that ask while one waits for
// invariant: the owner's answer all hear that one; what it found is kept as the last, untried before any.
export function networkOf(
    ask: () => Promise<Reached>,
    open: () => void,
    memory?: { readonly asked: () => boolean; readonly remember: () => void },
): Network {
    let last: Reached = memory?.asked() === true ? 'not-yet' : 'untried';
    let flying: Promise<Reached> | undefined;
    const landed = async (): Promise<Reached> => {
        try {
            last = await ask();
            if (last === 'allowed') {
                memory?.remember();
            }
        } finally {
            flying = undefined;
        }
        return last;
    };
    return {
        last: () => last,
        open,
        reach: async () => {
            flying ??= landed();
            return await flying;
        },
    };
}

// invariant: outside the process of the desktop nothing opens System Settings.
async function paned(): Promise<void> {
    try {
        await invoke('window_local_network_open');
    } catch {
        return;
    }
}

// invariant: the window comes back to the front by the webview's own focus; a stop leaves it heard no more.
function focusing(heard: () => void): () => void {
    globalThis.addEventListener('focus', heard);
    return () => {
        globalThis.removeEventListener('focus', heard);
    };
}

// invariant: a launch that says no HOME keeps under the key alone.
function keptUnder(home: string | undefined): string {
    return home === undefined ? KEPT : `${KEPT} ${home}`;
}

/** Where the webview keeps texts by key: its own `localStorage`, reached only when a text is kept or read. */
export type Store = () => Pick<Storage, 'getItem' | 'setItem'>;

function webview(): Pick<Storage, 'getItem' | 'setItem'> {
    return globalThis.localStorage;
}

// invariant: a webview that refuses to keep anything keeps nothing, and the desktop opens as at first.
function keep(store: Store, key: string, text: string): void {
    try {
        store().setItem(key, text);
    } catch {
        return;
    }
}

function kept(store: Store, key: string): string | undefined {
    try {
        return store().getItem(key) ?? undefined;
    } catch {
        return undefined;
    }
}

/**
 * The shell of macOS: the process shows the window once the page has drawn; what the desktop keeps is one text its
 * webview holds; `allow` reaches the process's one ask of the notifications, `login` its switch Open at login; `mac`
 * is what it read of this Mac at the launch, and `home` its HOME, which what it keeps is kept under, since the webview
 * keeps its store under the real user's Library, so a test's run reads nothing another kept (QA-REAL's finding 14).
 * What it asks is begun in `work`; `store` is the webview's unless a proof hands one; Local Network is the process's.
 * `app` is the name of the app its process gives, and every sentence the shell says names it.
 */
export function macosShell(work: Work, at: Placed, store: Store = webview): Shell {
    const { app, home, mac, version } = at;
    const key = keptUnder(home);
    return {
        ...(mac === undefined ? {} : { mac }),
        ...machineOf(app),
        allow: () => {
            work.begin(allow);
        },
        app,
        choices,
        drawn: () => {
            work.begin(ready);
        },
        focused: focusing,
        fresh: async () => await fresh(app),
        keep: (text) => {
            keep(store, key, text);
        },
        kept: () => kept(store, key),
        login: async (on) => await login(on, app),
        network: networkOf(
            reached,
            () => {
                work.begin(paned);
            },
            {
                asked: () => kept(store, `${key} network`) === 'checked',
                remember: () => {
                    keep(store, `${key} network`, 'checked');
                },
            },
        ),
        permissions: permitted,
        ...quitIn(work),
        refused,
        system: 'macos',
        ...(version === undefined ? {} : { version }),
    };
}
