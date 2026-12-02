import type { Files } from './files.ts';
import type { Connection, Hold, Listener } from './kernel.ts';

export type { Connection, Hold, Listener };

// value: what a file is, whatever its name: the device it is on and its number there.
export type Identity = { readonly dev: bigint; readonly ino: bigint };

// value: what the kernel says of the user the peer of a connection runs as: the user, or the system's number for why
// it says none.
export type Peered = { readonly errno: number } | { readonly value: number };

// value: the user the peer of a connection runs as, asked of the connection the runtime handed: a connection over a
// local socket alone has one.
export type Peer = (connection: object) => Promise<Peered>;

// value: a lock asked of the folder: its letting go once taken, `busy` while another holds it, or the sentence that
// refuses the file at its name.
export type Locked =
    | { readonly busy: true }
    | { readonly refused: string }
    | { readonly release: () => Promise<void> };

// value: the folder the engine works in, held by its descriptor from the moment it was judged: a socket listened on
// under a bare name in it, the lock taken on a file of its own under a bare name, what lies in it under a bare name,
// read with no link followed, and what a path leads to, each told by its identity. What it listens on and the lock it
// takes are let go by the process's end as well, if it comes first.
export type Held = {
    readonly at: (path: string) => Promise<Identity | undefined>;
    readonly close: () => Promise<void>;
    readonly listen: (name: string) => Promise<Listener | string>;
    readonly lock: (name: string) => Promise<Locked>;
    readonly remove: (name: string) => Promise<void>;
    readonly socket: (name: string) => Promise<Identity | undefined>;
};

// value: the system as the engine needs it, once its door is open: the peer of a connection, the folder of its state
// held, or the sentence that refuses it, a dial of a socket's path, which opens a connection its asker ends or fails,
// and the process's end, which lets go of what the folder handed it; the files below a folder, through the door, its
// path resolved once, a root that is a link holding the folder it names, and held open from then on, or
// `system.no-folder` thrown; the process's number and its user's, the time of the wall in milliseconds, and a wait of
// so many, which ends at once when its signal is aborted.
export type Local = {
    readonly dial: (path: string) => Promise<{ readonly end: () => void }>;
    readonly exit: (code: number) => never;
    readonly files: (root: string) => Promise<Files>;
    readonly held: (state: string) => Promise<Held | string>;
    readonly now: () => number;
    readonly peer: Peer;
    readonly pid: number;
    readonly signalled: (handler: (signal: 'SIGINT' | 'SIGTERM') => void) => () => void;
    readonly uid: number;
    readonly wait: (ms: number, cancelled?: AbortSignal) => Promise<void>;
};

// value: the system opened for a state folder in a home, or the sentence that says why not.
export type Opened = { readonly local: Local } | { readonly refused: string };

// value: the system the engine is composed with, over one kernel: the real one in a shipped program, never chosen at
// run time; it opens for a state folder in a home.
export type System = { readonly opened: (state: string, home: string) => Promise<Opened> };
