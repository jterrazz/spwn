import type { Hearing } from '../../../kernel/call/hearing.ts';
import type { Context } from '../../../kernel/confirmation/context.ts';
import type { Value } from '../../../kernel/secret/value.ts';
import type { Asked, EnclaveDoor } from './enclave.ts';
import type { FieldDoor } from './field.ts';
import type { Files } from './files.ts';
import type { Connection, Hold, Kept, KeychainDoor, Listener, Stat } from './kernel.ts';
import type { Keys, Sessions } from './terminal.ts';

export { UnstartedError } from './errors.ts';
export type { Asked, Connection, EnclaveDoor, FieldDoor, Hold, Kept, KeychainDoor, Listener, Stat };

// value: what a file is, whatever its name: the device it is on and its number there.
export type Identity = { readonly dev: bigint; readonly ino: bigint };

// value: what a folder is: its number is given again once it went, so also when it was made, 0 where its disk does not
// say, which tells it from another less surely.
export type FolderIdentity = Identity & { readonly born: bigint };

// value: what the kernel says of the user the peer of a connection runs as: the user, and the process while the
// system names it; that the connection was over before it was read; or the system's number for why it says none.
export type Peered =
    | { readonly errno: number }
    | { readonly gone: true }
    | { readonly pid?: number | undefined; readonly value: number };

// value: the user the peer of a connection runs as, asked of the connection the runtime handed: a connection over a
// local socket alone has one.
export type Peer = (connection: object) => Promise<Peered>;

// value: a lock asked of the folder: once taken, its letting go and its mark, the text its holder writes in it from
// its start, what it held past that text written over with ends of line, so that it reads as the mark alone, or the
// sentence that says why it was not written; `busy` while another holds it, with the mark that holder wrote, its ends
// cut, empty when it wrote none; or the sentence that refuses the file at its name.
export type Locked =
    | { readonly busy: true; readonly holder: string }
    | {
          readonly mark: (text: string) => Promise<string | undefined>;
          readonly release: () => Promise<void>;
      }
    | { readonly refused: string };

// value: a lock asked of the folder by a reader: once taken shared, beside any other reader, its letting go; `busy`
// while a writer holds it, with the mark that writer wrote; `absent` when no file stands at its name, and nothing is
// made; or the sentence that refuses the file at its name.
export type Shared =
    | { readonly absent: true }
    | { readonly busy: true; readonly holder: string }
    | { readonly refused: string }
    | { readonly release: () => Promise<void> };

// value: the folder the engine works in, held by its descriptor from the moment it was judged: a socket listened on
// under a bare name in it, the lock taken on a file of its own under a bare name, what lies in it under a bare name,
// read with no link followed, and what a path leads to, each told by its identity. What it listens on and the lock it
// takes are let go by the process's end as well, if it comes first; `shared` takes a lock as a reader, opened
// read-only with no link followed and made never. A file of it is made at 0600 under a bare name
// through its descriptor and never through a link, `link` when one stands there, and what a bare name holds is read
// with no link followed; `here` says whether its path still leads to the folder held. `renamed` moves a file from a
// bare name to another through its descriptor, never over anything at the new name, then flushes the folder to the
// disk. `names` lists the bare names in it, through its descriptor. `within` opens a folder inside
// it, `Inner`, made at 0700 first when `making`, nothing when it is not there and nothing is made, or the sentence that
// refuses it. A refusal of the system other than a name with nothing at it is thrown as `system.failed`.
export type Held = {
    readonly at: (path: string) => Promise<Identity | undefined>;
    readonly close: () => Promise<void>;
    readonly here: () => Promise<boolean>;
    readonly listen: (name: string) => Promise<Listener | string>;
    readonly lock: (name: string) => Promise<Locked>;
    readonly made: (name: string) => Promise<'link' | Stat>;
    readonly names: () => Promise<readonly string[]>;
    readonly path: string;
    readonly remove: (name: string) => Promise<void>;
    readonly renamed: (from: string, to: string) => Promise<void>;
    readonly shared: (name: string) => Promise<Shared>;
    readonly socket: (name: string) => Promise<Identity | undefined>;
    readonly stat: (name: string) => Promise<Stat | undefined>;
    readonly within: (name: string, making: boolean) => Promise<Inner | string | undefined>;
};

// value: a file of an inner folder opened to be written at its end: its bytes written whole after the last ones, a
// write the system refuses thrown as `system.failed`, and its closing.
export type Appending = {
    readonly close: () => Promise<void>;
    readonly write: (bytes: Uint8Array) => Promise<void>;
};

// value: a place in a particular file, counted in bytes from its start.
export type FileMark = { readonly file: Identity; readonly offset: number };

// value: the bytes read and the place the first of them came from.
export type Portion = FileMark & { readonly bytes: Uint8Array };

// value: a folder inside the held one, opened through its descriptor with no link followed and its user's alone at
// 0700, and held by its own descriptor: a file of it opened to be written at its end, made at 0600 when it is not
// there, and moved aside under `older` first when it holds more than `past` bytes. A read starts at the mark given
// when the file is the same and still reaches it, otherwise at the beginning. Either operation is allowed only
// when it is a regular file of its user's with one name that neither the group nor the others may read, else the
// sentence that refuses it; nothing read for a name with nothing at it.
export type Inner = {
    readonly appended: (
        name: string,
        aside: { readonly older: string; readonly past: number },
    ) => Promise<Appending | string>;
    readonly close: () => Promise<void>;
    readonly read: (name: string, from?: FileMark) => Promise<Portion | string | undefined>;
};

// value: the folder of the program's data in a home, and the bare name of a folder inside it the engine keeps alone.
export type Housed = { readonly data: string; readonly home: string; readonly name: string };

// value: the system as the engine needs it, once its door is open: the peer of a connection, the folder of its state
// held, or the sentence that refuses it, a dial of a socket's path, which opens a connection its asker ends or fails,
// and the process's end, which lets go of what the folder handed it; the files below a folder, through the door, its
// path resolved once, a root that is a link holding the folder it names, and held open from then on, the same files
// answering every ask of the same folder, or `system.no-folder` thrown; the process's number and its user's, the time of the wall in milliseconds, and a wait of
// so many, which ends at once when its signal is aborted. `housed` makes the folder of the data as the folder of the
// state is made and judged, then the folder `name` in it at 0700 through its descriptor, opened with no link followed:
// nothing when both are the user's alone at 0700, else the sentence that refuses. `keychain` is the door's own acts on
// a keychain file, which reach spwn's items alone and never draw a prompt. `enclave` is the door's own acts on a key
// of this Mac's Secure Enclave and the sheet that asks its owner. `field` is the door's own hidden field.
// `account` is the home the system's list of users gives the account this process runs as, whatever HOME says, empty when the list names none. `alive` is whether a process of
// that number stands, as `kill(pid, 0)` answers it: one the kernel finds, this user's or another's, and never a number
// that is not a whole positive one.
export type Local = {
    readonly account: () => Promise<string>;
    readonly alive: (pid: number) => Promise<boolean>;
    readonly dial: (path: string) => Promise<{ readonly end: () => void }>;
    readonly enclave: EnclaveDoor;
    readonly exit: (code: number) => never;
    readonly field: FieldDoor;
    readonly files: (root: string) => Promise<Files>;
    readonly held: (state: string) => Promise<Held | string>;
    readonly housed: (where: Housed) => Promise<string | undefined>;
    readonly keychain: KeychainDoor;
    readonly now: () => number;
    readonly peer: Peer;
    readonly pid: number;
    readonly signalled: (handler: (signal: 'SIGINT' | 'SIGTERM') => void) => () => void;
    readonly uid: number;
    // value: the files below a folder for one use of them: opened when it starts and let go when it ends, however it
    // ends, so nothing holds the disk the folder is on in between.
    readonly visited: <Value>(
        root: string,
        use: (files: Files) => Promise<Value>,
    ) => Promise<Value>;
    readonly wait: (ms: number, cancelled?: AbortSignal, reason?: string) => Promise<void>;
};

// value: the system opened for a state folder in a home, or the sentence that says why not.
export type Opened = { readonly local: Local } | { readonly refused: string };

// value: one program to run: what it is, what it is told, where, with what, and how much of its answer is kept. The
// program is a path from the root, or a bare name found on the PATH of `env` and nowhere else; `dir` is the folder it
// runs in, a path from the root, none the folder of the engine; `env` is its whole environment, `NAME=value` each,
// nothing of the engine's own added to it; `most` is the most bytes kept of what it says, its output and its errors
// together, none or zero a mebibyte; `input` is what it reads on its standard input, held as a secret so that no print
// of the command shows it, none or an empty one nothing to read. A secret a program is told travels in `input`, never
// in `args`, where any process of the computer reads it. `heard` is told what the program says on its output as each
// chunk is read, decoded, before the run answers, its errors never: a hearer that throws is passed over. `overheard` is
// told its output and its errors alike, for a program that says on either what a person must read while it waits, and
// says how long it may wait. `bytes`
// asks for its output as the bytes it said too, for a program whose output is no text. `talk` asks a program as it runs,
// in place of an `input`. `onto` is a file, by a path from the root, the program is handed as its standard input in
// place of both, to write on through `/dev/fd/0`: it stays the program's own once the engine ended, and what the
// program writes there it never reads back. `started` is told the pid of the program as soon as it runs, which leads a
// group of its own.
export type Command = {
    readonly args?: readonly string[];
    readonly bytes?: boolean;
    readonly dir?: string;
    readonly env?: readonly string[];
    readonly heard?: (said: string) => void;
    readonly input?: Value;
    readonly most?: number;
    readonly onto?: string;
    readonly overheard?: Hearing;
    readonly program: string;
    readonly started?: (pid: number) => void;
    readonly talk?: Talk;
};

// value: a program talked with as it runs, which nothing secret is told through: `first` is written to its input as
// it starts, then each chunk of its output, as it is read and kept, is handed to `next`, and what `next` answers is
// written to its input in turn, the input kept open; an answer of none, or a `next` that throws, ends its input, and so
// does the program's own end.
export type Talk = {
    readonly first: Uint8Array;
    readonly next: (said: Uint8Array) => Uint8Array | undefined;
};

// value: what a program that ran answered, and how it ended; its output as the bytes it said, when its command asked.
export type Ran = {
    readonly bytes?: Uint8Array;
    readonly errors: string;
    readonly exit: number;
    readonly output: string;
};

// value: how a program is told to end, or is ended.
export type Ending = 'SIGKILL' | 'SIGTERM';

// value: the one door a program of a computer is run through. A program that ran and failed is an answer, with its exit
// status; a failure thrown is a program that could not run, was interrupted, or said more than its bound; it is an
// `UnstartedError` when the program was never started. It answers
// once every process it started has ended, and it never waits on a question: what the program reads is its input, or
// what its talk answers, and nothing past it.
// invariant: `signalled` tells the whole group a program leads to end, by the number of that program, one an ended
// engine started among them. A group already gone is no failure: whoever asks reads the program again.
export type Runner = {
    readonly run: (context: Context, command: Command) => Promise<Ran>;
    readonly signalled?: (leader: number, signal: Ending) => Promise<void>;
};

// value: who owns a file: the system's root, the account the engine runs as, or another account.
export type Owner = 'other' | 'root' | 'self';

// value: a mode of a file, its nine bits of permission.
export type Permissions = number;

// value: how long a file is, and, in nanoseconds, when its bytes were last written and when anything of it last changed:
// the last is the system's alone to set, so no write, no new name and no mode set leaves it as it was.
export type State = { readonly bytes: bigint; readonly file: bigint; readonly size: number };

// value: a program installed on this computer as the door reads it, never running it: the file its links lead to, who
// owns that file, its nine bits of permission, its first bytes, at most four, and which file and which folder it is, so
// a later read says whether either was replaced, and who owns that folder and its nine bits of permission; and `state`,
// how long the file is and when it last changed, left out where the system does not say.
export type Installed = {
    readonly file: Identity;
    readonly folder: Identity;
    readonly folderOwner: Owner;
    readonly folderPermissions: Permissions;
    readonly head: Uint8Array;
    readonly owner: Owner;
    readonly path: string;
    readonly permissions: Permissions;
    readonly state?: State;
};

// value: the one door a program installed on this computer is read through before anything runs it. The path is from
// the root and clean; its links are followed to the file they lead to, which is read only when it is a plain file, and
// never past its first four bytes. A path nothing is at answers nothing, and no failure; anything else at it is
// `system.not-a-file`.
export type Installs = {
    readonly installed: (context: Context, path: string) => Promise<Installed | undefined>;
};

// value: the system the engine is composed with, over one kernel: the real one in a shipped program, never chosen at
// run time; it opens for a state folder in a home, runs the programs of the computer, and reads a program installed.
// `looked` reads, and makes nothing, whether the folders from the home to a folder `name` inside the folder of the data
// that stand are the engine's own: nothing when they are, a folder not made yet included, else the sentence that
// refuses. `standing` opens it for a reader with no engine: the folders from the home to the folder of the state judged
// as `opened` judges them and none made, nothing when one is not there, else the system opened as `opened` opens it,
// its door loaded from a folder of its own outside the home, taken away before it answers: it writes nothing in the
// home.
export type System = {
    readonly installs: Installs;
    readonly looked: (where: Housed) => Promise<string | undefined>;
    readonly opened: (state: string, home: string) => Promise<Opened>;
    readonly programs: Runner;
    readonly sessions: Sessions;
    readonly standing: (state: string, home: string) => Promise<Opened | undefined>;
    readonly typing: () => Promise<Keys>;
};
