// value: what a file is, whatever its name: the device it is on and its number there.
export type Identity = { readonly dev: bigint; readonly ino: bigint };

// value: what the kernel says of the user the peer of a connection runs as: the user, or the system's number for why
// it says none.
export type Peered = { readonly errno: number } | { readonly value: number };

// value: the user the peer of a connection runs as, asked of the connection the runtime handed: a connection over a
// local socket alone has one.
export type Peer = (connection: object) => Peered;

// value: a lock asked of the folder: its letting go once taken, `busy` while another holds it, or the sentence that
// refuses the file at its name.
export type Locked =
    | { readonly busy: true }
    | { readonly refused: string }
    | { readonly release: () => void };

// value: the folder the engine works in, held by its descriptor from the moment it was judged: what is moved into it,
// the lock taken on a file of its own under a bare name, what lies in it under a bare name, read with no link
// followed, and what a path leads to, each told by its identity.
export type Held = {
    readonly at: (path: string) => Identity | undefined;
    readonly close: () => void;
    readonly enter: () => string | undefined;
    readonly lock: (name: string) => Locked;
    readonly remove: (name: string) => void;
    readonly socket: (name: string) => Identity | undefined;
};

// value: the system as the engine's socket needs it, once its door is open: the peer of a connection, and the folder
// of its state held, or the sentence that refuses it.
export type Local = {
    readonly held: (state: string) => Held | string;
    readonly peer: Peer;
};

// value: the system opened for a state folder in a home, or the sentence that says why not.
export type Opened = { readonly local: Local } | { readonly refused: string };
