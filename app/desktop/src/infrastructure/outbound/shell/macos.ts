import { invoke } from '@tauri-apps/api/core';

import type {
    Granted,
    Granting,
    Mac,
    Opened,
    Permission,
    Ran,
    Reached,
    Shell,
    Switched,
} from '../../../application/gateway/shell.ts';
import type { Work } from '../../../application/gateway/work.ts';

// value: the one key the desktop writes in what its own webview keeps, before the HOME it is kept under.
const KEPT = 'spwn.desktop';

/** What the process of the desktop says of its launch. */
export type Launched = {
    readonly dev: boolean;
    readonly home?: string;
    readonly unplaced?: string;
    readonly words: string[];
};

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
 * the owner can mend, that reason, `unplaced`; and the HOME it runs with, `home`, read only as a path from the root.
 * An answer of any other shape is a release that asks for nothing.
 */
export function launchOf(said: unknown): Launched {
    const launch: object = typeof said === 'object' && said !== null ? said : {};
    const words: unknown = Reflect.get(launch, 'words');
    const unplaced: unknown = Reflect.get(launch, 'unplaced');
    const home: unknown = Reflect.get(launch, 'home');
    return {
        dev: Reflect.get(launch, 'dev') === true,
        ...(typeof home === 'string' && home.startsWith('/') ? { home } : {}),
        ...(typeof unplaced === 'string' && unplaced !== '' ? { unplaced } : {}),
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
    const login = typeof kind === 'string' ? SWITCHED[kind] : undefined;
    return { login: login ?? 'unread', state: 'switched' };
}

// invariant: a refusal of the process is said in macOS's words, its `message`, or in the process's own.
function switchRefused(error: unknown): string {
    const message: unknown =
        typeof error === 'object' && error !== null ? Reflect.get(error, 'message') : error;
    return refusedOf(message);
}

// invariant: the login item is switched by the process alone, at the owner's press; outside that process nothing
// invariant: answers, and the press is refused.
async function login(on: boolean): Promise<Switched> {
    try {
        return switchedOf(await invoke('login_show', { shown: on }));
    } catch (error) {
        return { state: 'refused', why: switchRefused(error) };
    }
}

// invariant: the refusal is read again each time no engine answers; an answer that is no text, or a process that
// invariant: does not answer, is none.
async function refused(): Promise<string | undefined> {
    try {
        const said: unknown = await invoke('window_refused');
        return typeof said === 'string' && said.trim() !== '' ? said : undefined;
    } catch {
        return undefined;
    }
}

function refusedOf(error: unknown): string {
    return typeof error === 'string' && error !== ''
        ? error
        : 'Spwn Next did not answer: it may be closing';
}

/**
 * One command as `reach_exec` answers it, `{ exit, output, said, cut, ended }`: an exit that is no whole number is
 * none, and an answer of any other shape is refused, saying it could not be read.
 */
export function ranOf(said: unknown): Ran {
    const ran: object = typeof said === 'object' && said !== null ? said : {};
    const exit: unknown = Reflect.get(ran, 'exit');
    const output: unknown = Reflect.get(ran, 'output');
    const told: unknown = Reflect.get(ran, 'said');
    const cut: unknown = Reflect.get(ran, 'cut');
    const ended: unknown = Reflect.get(ran, 'ended');
    if (
        typeof output !== 'string' ||
        typeof told !== 'string' ||
        typeof cut !== 'boolean' ||
        typeof ended !== 'boolean'
    ) {
        return { state: 'refused', why: 'what the command became could not be read' };
    }
    return {
        cut,
        ended,
        ...(typeof exit === 'number' && Number.isInteger(exit) ? { exit } : {}),
        output,
        said: told,
        state: 'ran',
    };
}

// invariant: a terminal is opened by the process alone, on the machine by its name; what refuses it is said in the
// invariant: process's words, and outside that process nothing answers.
async function terminal(machine: string): Promise<Opened> {
    try {
        await invoke('reach_terminal', { machine });
        return { state: 'done' };
    } catch (error) {
        return { state: 'refused', why: refusedOf(error) };
    }
}

// invariant: one command is run by the process alone, as its words, never as a line a shell reads.
async function exec(machine: string, command: readonly string[]): Promise<Ran> {
    try {
        return ranOf(await invoke('reach_exec', { command, machine }));
    } catch (error) {
        return { state: 'refused', why: refusedOf(error) };
    }
}

/** The words the process says a try of Local Network in (`native/src/reach.rs`), but the one for an answer unread. */
export const REACHED = ['allowed', 'dropped', 'no-machine'] as const;

/** A try of Local Network as `window_local_network` answers it: a word the window knows, any other not read. */
export function reachedOf(said: unknown): Reached {
    return REACHED.find((known) => known === said) ?? 'unread';
}

// invariant: each call tries once, from the process of the app, which macOS holds the grant of; outside that process
// invariant: nothing answers, and nothing was read.
async function reached(): Promise<Reached> {
    try {
        return reachedOf(await invoke('window_local_network'));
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
 * The shell of macOS: the process of the desktop shows its window once the page has drawn, and what the desktop
 * keeps is one text its own webview holds; `allow` reaches the process's one ask of the notifications; `mac` is what
 * the process read of this Mac at the launch, if anything, and `home` the HOME it runs with, which what it keeps is
 * kept under: the webview macOS lends keeps its store under the real user's Library whatever HOME says, so a run
 * under another HOME, a test's, reads nothing another run kept and opens as at first (QA-REAL's finding 14). What it
 * asks of the process is begun in the `work` the desktop holds; `store` is the webview's own, unless a proof hands one.
 * Local Network is tried and its pane opened by the process, and the window's returns to the front are its focus.
 */
export function macosShell(work: Work, mac?: Mac, home?: string, store: Store = webview): Shell {
    const key = keptUnder(home);
    return {
        ...(mac === undefined ? {} : { mac }),
        allow: () => {
            work.begin(allow);
        },
        drawn: () => {
            work.begin(ready);
        },
        exec,
        focused: focusing,
        keep: (text) => {
            keep(store, key, text);
        },
        kept: () => kept(store, key),
        login,
        network: {
            open: () => {
                work.begin(paned);
            },
            reach: reached,
        },
        permissions: permitted,
        refused,
        system: 'macos',
        terminal,
    };
}
