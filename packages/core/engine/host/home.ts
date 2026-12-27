import type { Home } from '../../extension/machine.ts';
import { leaf, roots } from '../../kernel/configuration/place.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import { held, refused } from '../../kernel/failure/failure.ts';
import { Mode } from '../../kernel/failure/mode.ts';
import { changed, noFile, noFolder, respelled } from '../system/contract/errors.ts';
import type { Files } from '../system/contract/files.ts';
import type { FolderIdentity } from '../system/contract/local.ts';

export const homeless = new Mode({
    code: 'extension.no-home',
    repair: 'check that the machine is running, or reach its files by a command run there',
    type: refused,
    when: "the files of a home are reached on This Mac alone, and this machine's by its commands",
});

export const claimed = new Mode({
    code: 'extension.claimed',
    repair: 'set the tool to keep its files in a folder of its own, then run it again',
    type: refused,
    when: 'the place lies in a folder another program keeps in the home, so nothing there changed',
});

// value: the home of This Mac as the engine holds it, the one owner of its files: what an extension with the grant
// `host-files` is handed, and the plain files an extension with the grant `home-files` reads and removes by name.
export type Held = Home & {
    // invariant: the bytes of a plain file below the home, up to 1 MiB, through the one door; a file not there, a link
    // on its way and a file of a second name are errors.
    readonly file: (context: Context, at: string) => Promise<Uint8Array>;
    // invariant: a plain file below the home is read, then removed as it was read, so one that changed between is kept;
    // one in a folder another program keeps in the home is refused as `claimed`, and nothing goes.
    readonly remove: (context: Context, at: string) => Promise<void>;
    // invariant: a folder below the home is made as the owner's alone, mode 0700, with every folder on its way that is
    // not there; one in a folder another program keeps in the home is refused as `claimed`, and nothing is made.
    readonly private: (context: Context, folder: string) => Promise<void>;
};

// value: the most bytes a file of the home is read with.
const settings = 65_536;

// value: the most bytes a plain file of a folder of the home is read with.
const plainMost = 1_048_576;

function said(error: unknown, ...codes: readonly string[]): boolean {
    const known = held(error);
    return known !== undefined && codes.includes(known.mode.code);
}

// value: whether a path is whole and clean as Go's `filepath.IsAbs` and `filepath.Clean` judge it: absolute, with no
// empty, `.` or `..` part, and no slash at its end but the root's own.
function whole(at: string): boolean {
    if (at === '/') {
        return true;
    }
    return (
        at.startsWith('/') &&
        at
            .slice(1)
            .split('/')
            .every((part) => part !== '' && part !== '.' && part !== '..')
    );
}

// invariant: the home never changes a folder another program keeps in it. A folder beside the program's own leaf in
// the root of state names a program, and that program's folder of the same name in each root the system gives is its
// own; a name is refused as `claimed` when the door says the deepest folder of its way that is there, or one above
// it, is one of those folders, each known by its device and its number, so neither a link nor another spelling of a
// name reaches one. A root of state the door cannot list, a link the first, refuses every name.
async function claim(context: Context, files: Files, name: string): Promise<void> {
    let names: readonly string[];
    try {
        names = await files.list(context, roots[0] ?? '');
    } catch (error) {
        if (said(error, noFolder.code)) {
            return;
        }
        throw claimed.because(name, error);
    }
    const others = names
        .filter((other) => other !== leaf)
        .flatMap((other) => roots.map((root) => `${root}/${other}`));
    let under: boolean;
    try {
        under = await files.under(context, name, others);
    } catch (error) {
        throw claimed.because(name, error);
    }
    if (under) {
        throw claimed.of(name);
    }
}

// invariant: a folder is there when the door lists it; a name it says is no folder is none, and every other answer, a
// link the first, is an error.
async function holds(context: Context, files: Files, folder: string): Promise<boolean> {
    try {
        await files.list(context, folder);
        return true;
    } catch (error) {
        if (said(error, noFolder.code)) {
            return false;
        }
        throw error;
    }
}

function told({ born, dev, ino }: FolderIdentity): string {
    return `${String(dev)}:${String(ino)}:${String(born)}`;
}

// invariant: a folder is told by its device, its number and when it was made, less surely where the disk does not say
// when, and one not there by nothing, with the name the disk spells it by where it holds it under another case or form;
// a link is an error, as `holds` answers it.
async function identityOf(
    context: Context,
    files: Files,
    folder: string,
): ReturnType<Home['identity']> {
    try {
        const found = await files.identity(context, folder);
        return { is: told(found), sure: found.born > 0n };
    } catch (error) {
        const refusal = held(error);
        if (refusal?.mode === respelled) {
            return { is: '', spelled: refusal.said(), sure: true };
        }
        if (said(error, noFolder.code)) {
            return { is: '', sure: true };
        }
        throw error;
    }
}

// invariant: a file is read by the door, held to its bounds; a name the door says is no file, or under no folder, is
// nothing there, and every other answer, a link the first, is an error.
async function settingsOf(
    context: Context,
    files: Files,
    file: string,
): Promise<readonly [Uint8Array, boolean]> {
    try {
        const read = await files.read(context, file, settings);
        return [read.bytes, true];
    } catch (error) {
        if (said(error, noFile.code, noFolder.code)) {
            return [new Uint8Array(), false];
        }
        throw error;
    }
}

// invariant: a path is below the home when it is whole and clean and the home is a folder on its way; what is below
// is read as the home's programs wrote it, so a link on the way is still refused by the door that is handed it. A path
// below the home that lies in another program's folder is refused as `claimed`.
async function below(
    context: Context,
    files: Files,
    root: string,
    at: string,
): Promise<readonly [string, boolean]> {
    const prefix = `${root.endsWith('/') ? root.slice(0, -1) : root}/`;
    if (!whole(at) || !at.startsWith(prefix)) {
        return ['', false];
    }
    const name = at.slice(prefix.length);
    await claim(context, files, name);
    return [name, true];
}

// value: the home of This Mac: the files of the one door, opened on that home, and the whole path the machine's
// programs know it by.
export function home(root: string, files: Files): Held {
    return {
        erase: async (context, folder, identity) => {
            await claim(context, files, folder);
            if (identity === undefined) {
                await files.erase(context, folder);
                return;
            }
            const now = await files.identity(context, folder);
            if (told(now) !== identity) {
                throw changed.of(folder);
            }
            await files.erase(context, folder, now);
        },
        file: async (context, at) => {
            const read = await files.read(context, at, plainMost);
            return read.bytes;
        },
        holds: async (context, folder) => await holds(context, files, folder),
        identity: async (context, folder) => await identityOf(context, files, folder),
        make: async (context, folder) => {
            await claim(context, files, folder);
            await files.make(context, folder);
        },
        move: async (context, from, to) => {
            await claim(context, files, from);
            await claim(context, files, to);
            await files.move(context, from, to);
        },
        private: async (context, folder) => {
            await claim(context, files, folder);
            await files.private(context, folder);
        },
        read: async (context, file) => await settingsOf(context, files, file),
        remove: async (context, at) => {
            await claim(context, files, at);
            const read = await files.read(context, at, plainMost);
            await files.remove(context, at, read.seen);
        },
        within: async (context, at) => await below(context, files, root, at),
    };
}
