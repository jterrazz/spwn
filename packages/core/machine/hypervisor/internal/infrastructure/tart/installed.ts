import type { Files } from '../../../../../engine/system/contract/files.ts';
import type { Installed, Installs } from '../../../../../engine/system/contract/local.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../../kernel/failure/failure.ts';
import { tartMissing, tartUntrusted } from '../../../contract/modes.ts';

// value: the system the engine runs on, by the word Go's `runtime.GOOS` says it with.
export type On = 'darwin' | 'linux';

// value: the first bytes of a program of each system: Mach-O, thin in either order or universal, on a Mac, and ELF on
// Linux.
const native: Readonly<Record<On, readonly (readonly number[])[]>> = {
    darwin: [
        [0xcf, 0xfa, 0xed, 0xfe],
        [0xce, 0xfa, 0xed, 0xfe],
        [0xfe, 0xed, 0xfa, 0xcf],
        [0xfe, 0xed, 0xfa, 0xce],
        [0xca, 0xfe, 0xba, 0xbe],
    ],
    linux: [[0x7f, 0x45, 0x4c, 0x46]],
};

// value: the engine's own `tart`: the program of the app `tart.app` in the folder `tart` of its folder of data.
export function place(data: string): string {
    return `${data}/tart/tart.app/Contents/MacOS/tart`;
}

function folderOf(path: string): string {
    return path.slice(0, Math.max(1, path.lastIndexOf('/')));
}

function equal(head: Uint8Array, magic: readonly number[]): boolean {
    return head.length === magic.length && magic.every((byte, at) => head[at] === byte);
}

function bit(mode: number, value: number): boolean {
    return Math.trunc(mode / value) % 2 === 1;
}

// value: whether a mode lets its group or anyone else write.
function othersWrite(mode: number): boolean {
    return bit(mode, 0o020) || bit(mode, 0o002);
}

// value: whether a mode lets anyone run it.
function runnable(mode: number): boolean {
    return bit(mode, 0o100) || bit(mode, 0o010) || bit(mode, 0o001);
}

// invariant: the file found is trusted only when it is the file at the place itself, its path as the door read it after
// every link, so a place that is a link, or lies under one, is refused; when it is a program of the system the engine
// runs on, never a script; owned by the account the engine runs as and writable by no one else; in a folder that is
// the account's too and that no one else can write.
function untrusted(found: Installed, on: On, at: string): string {
    const folder = folderOf(found.path);
    const checks: readonly (readonly [boolean, string])[] = [
        [found.path !== at, `${at} is a link`],
        [found.head[0] === 0x23 && found.head[1] === 0x21, `${found.path} is a script`],
        [
            !native[on].some((magic) => equal(found.head, magic)),
            `${found.path} is no program of ${on}`,
        ],
        [found.owner !== 'self', `${found.path} is not owned by the engine's account`],
        [othersWrite(found.permissions), `${found.path} can be changed by others than its owner`],
        [!runnable(found.permissions), `${found.path} cannot be run`],
        [found.folderOwner !== 'self', `${folder} is not owned by the engine's account`],
        [othersWrite(found.folderPermissions), `${folder} can be changed by others than its owner`],
    ];
    return checks.find(([refused]) => refused)?.[1] ?? '';
}

// invariant: `tart` is never looked for by its name on a PATH, nor where Homebrew installs it, so a script put first on
// the PATH, or a program the admin group can change, is never run. The engine runs its own copy alone, at its place,
// by its absolute path, and only when that path is the file itself and the file is trusted. Nothing there, or an
// empty file, which nobody can run, is `tartMissing`; anything else there is `tartUntrusted`. What is answered is the file as it was read, with the device
// and inode of the file and of its folder, which every run is held to.
export async function find(
    context: Context,
    installs: Installs,
    on: On,
    at: string,
): Promise<Installed> {
    let found: Installed | undefined;
    try {
        found = await installs.installed(context, at);
    } catch (error) {
        throw tartUntrusted.because(at, error);
    }
    if (found === undefined || found.head.length === 0) {
        throw tartMissing.of(at);
    }
    const why = untrusted(found, on, at);
    if (why !== '') {
        throw tartUntrusted.of(`${at}: ${why}`);
    }
    return found;
}

// value: whether nothing that can be run stands at the place; a file there that is refused is not nothing.
export async function gone(
    context: Context,
    installs: Installs,
    on: On,
    at: string,
): Promise<boolean> {
    try {
        await find(context, installs, on, at);
        return false;
    } catch (error) {
        return failure(error)?.mode.code === tartMissing.code;
    }
}

// invariant: before each run the file at its place is read again, and it is run only when it is still the one `find`
// answered: the same file in the same folder, by device and inode, and still a program only its owner can change.
// What is answered is the file as it is now.
export async function held(
    context: Context,
    installs: Installs,
    read: { readonly at: string; readonly on: On; readonly was: Installed },
): Promise<Installed> {
    const { at, on, was } = read;
    const now = await find(context, installs, on, at);
    if (
        now.file.dev !== was.file.dev ||
        now.file.ino !== was.file.ino ||
        now.folder.dev !== was.folder.dev ||
        now.folder.ino !== was.folder.ino
    ) {
        throw tartUntrusted.of(`${at}: ${at} is not the file it was when the engine read it`);
    }
    return now;
}

// value: where the program and the sum recorded for it at install are, below the engine's folder of data, the root of
// the door of files.
export const programIn = 'tart.app/Contents/MacOS/tart';
export const sumIn = 'tart.sum';
export const programName = `tart/${programIn}`;
export const sumName = `tart/${sumIn}`;

// value: the most bytes of the program that are read to be summed, and of the sum recorded for it.
export const programBound = 256 * 1024 * 1024;
const sumBound = 128;

// value: the sha256 of a file, by the door of files, which reads it chunk by chunk and holds none of it whole.
export async function summed(
    context: Context,
    files: Files,
    name: string,
    most: number,
): Promise<string> {
    return await files.digest(context, name, most);
}

// value: the sum recorded for the program when it was placed.
async function recorded(context: Context, files: Files): Promise<string> {
    try {
        const { bytes } = await files.read(context, sumName, sumBound);
        return new TextDecoder().decode(bytes).trim();
    } catch (error) {
        throw tartUntrusted.because(`${sumName}: no sum was recorded at install`, error);
    }
}

// invariant: a sum taken of the program is held to the one recorded when it was placed, read again each time.
export async function agreed(context: Context, files: Files, sum: string): Promise<void> {
    if ((await recorded(context, files)) !== sum) {
        throw tartUntrusted.of(`${programName}: its bytes are not the ones summed at install`);
    }
}

// invariant: the program is run only when the sum of its bytes, the sha256 the door of files took of them as it read
// them, is the one recorded when it was placed: a sum never recorded, one that is not a sum, or another sum, is
// `tartUntrusted`, so a program put there by anything but the install is never run. The bytes are summed once, by the
// door, chunk by chunk, never again whole here: a run of `tart` holds the engine's one thread no longer than a chunk. What is
// answered is the sum.
export async function sealed(context: Context, files: Files): Promise<string> {
    const wanted = await recorded(context, files);
    let sum;
    try {
        sum = await summed(context, files, programName, programBound);
    } catch (error) {
        throw tartUntrusted.because(programName, error);
    }
    if (wanted !== sum) {
        throw tartUntrusted.of(`${programName}: its bytes are not the ones summed at install`);
    }
    return sum;
}
