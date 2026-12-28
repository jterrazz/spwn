import { lastingFolder } from '@spwn/test/run';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import type { Machine as Handle, Traits } from '../../../../extension/machine.ts';
import { home as heldHome } from '../../../host/host.ts';
import type { Held } from '../../../host/host.ts';
import { createSystem, realKernel } from '../../../system/composition.ts';
import { noDoor } from '../../../system/contract/errors.ts';
import type { Files } from '../../../system/contract/files.ts';
import type { Local } from '../../../system/contract/local.ts';

export { mark } from '../../../../extension/__tests__/__setup__/machine.ts';

// value: a file laid under a home: its text, and the mode and the owner the disk gave it.
export interface Laid {
    readonly content: string;
    readonly mode: number;
    readonly owner?: string;
}

// value: a reach to files only a home holds the door to, refused.
export function unheld(name: string): never {
    throw noDoor.of(name);
}

// value: the handle of a machine whose reach to files is shut, whatever the machine itself holds the door to.
export function shut(name: string, base: Handle): Handle {
    return {
        address: async () => await Promise.resolve(''),
        configuration: base.configuration,
        engine: base.engine,
        entries: base.entries,
        facts: base.facts,
        guest: base.guest,
        history: base.history,
        home: base.home,
        installed: async () => await Promise.resolve(unheld(name)),
        installedEach: async () => await Promise.resolve(unheld(name)),
        name: base.name,
        mark: base.mark,
        now: base.now,
        read: async () => await Promise.resolve(unheld(name)),
        readEach: async () => await Promise.resolve(unheld(name)),
        remember: base.remember,
        remove: async () => {
            await Promise.resolve(unheld(name));
        },
        root: async () => await Promise.resolve(unheld(name)),
        run: base.run,
        runGiven: base.runGiven,
        turn: base.turn,
        fileNaming: base.fileNaming,
        turnedHere: base.turnedHere,
        upheld: base.upheld,
        turnedOn: base.turnedOn,
    };
}

// invariant: the owner a file of the proof's folder has for a machine whose user is `self`: none when the disk says it
// is that user's, `root` when it is root's, and a refusal for any other, whom no account of the machine names.
export function ownerOf(at: string, uid: number, self: number): string | undefined {
    if (uid === self) {
        return undefined;
    }
    if (uid === 0) {
        return 'root';
    }
    throw new Error(`${at}: owned by the user ${String(uid)}, whom the machine has no account for`);
}

// invariant: the files of a folder of the proof, each regular file by its path below it, as a ground lays them, with
// the mode and the owner the disk gives it. What no model of a machine reads is refused, never dropped: a link, and a
// mode with a bit above the nine of permission.
export function laid(root: string, self: number = process.getuid?.() ?? 0): Record<string, Laid> {
    const files: Record<string, Laid> = {};
    for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
        const at = join(entry.parentPath, entry.name);
        const below = relative(root, at);
        if (entry.isSymbolicLink()) {
            throw new Error(`${below}: a link, which no model of the machine reads`);
        }
        if (entry.isFile()) {
            const stat = lstatSync(at);
            if (Math.trunc((stat.mode % 0o1_0000) / 0o1000) !== 0) {
                throw new Error(
                    `${below}: a mode with a bit above the nine of permission, which no model of the machine reads`,
                );
            }
            const owner = ownerOf(below, stat.uid, self);
            files[below] = {
                content: readFileSync(at, 'utf8'),
                mode: stat.mode % 0o1000,
                ...(owner === undefined ? {} : { owner }),
            };
        }
    }
    return files;
}

// value: the real kernel as the shipped engine composes it, but for the process's end: a proof's process is not ended,
// it throws what its end was asked with.
export const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

let opening: Promise<Local> | undefined;

// invariant: the door to the files of a folder of the proof is the engine's own, opened once for the process over a
// folder of its own state, which goes with the process.
async function opened(): Promise<Local> {
    const scratch = lastingFolder('extensiontest-door');
    const told = await createSystem(kernel).opened(join(scratch, 'state'), scratch);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    return told.local;
}

// value: the files of a folder of the proof, through the engine's own door, the one the process opened.
export async function filesAt(folder: string): Promise<Files> {
    opening ??= opened();
    const local = await opening;
    return await local.files(folder);
}

// value: the files of a home that read as they are and fail every change with why, as a disk gone midway does.
function failing(files: Files, why: Error): Files {
    return {
        discard: async (context, folder) => {
            await files.discard(context, folder);
        },
        erase: async () => {
            await Promise.reject(why);
        },
        exchange: async (context, one, other) => {
            await files.exchange(context, one, other);
        },
        identity: async (context, folder) => await files.identity(context, folder),
        digest: async (context, name, most) => await files.digest(context, name, most),
        folderMode: async (context, folder) => await files.folderMode(context, folder),
        list: async (context, folder) => await files.list(context, folder),
        make: async () => {
            await Promise.reject(why);
        },
        move: async () => {
            await Promise.reject(why);
        },
        pour: async () => {
            await Promise.reject(why);
        },
        private: async (context, folder) => {
            await files.private(context, folder);
        },
        read: async (context, name, most) => await files.read(context, name, most),
        remove: async (context, name, seen) => {
            await files.remove(context, name, seen);
        },
        stream: async (context, name, most) => await files.stream(context, name, most),
        tail: async (context, name, most) => await files.tail(context, name, most),
        tighten: async (context, name) => {
            await files.tighten(context, name);
        },
        under: async (context, name, folders) => await files.under(context, name, folders),
        unlink: async (context, name, target) => {
            await files.unlink(context, name, target);
        },
        unpack: async (context, archive, into, bounds) => {
            await files.unpack(context, archive, into, bounds);
        },
        write: async (context, name, put) => {
            await files.write(context, name, put);
        },
    };
}

// invariant: the home of a machine is held as the engine holds This Mac's, so its folders and its plain files go
// through one owner; a machine with no home holds no door.
export async function heldAt(name: string, home: string, fails: Error | undefined): Promise<Held> {
    if (home === '') {
        return unheld(name);
    }
    const files = await filesAt(home);
    return heldHome(home, fails === undefined ? files : failing(files, fails));
}

// value: a handle that reaches the files of the home alone, as the engine's handle of the Mac it runs on does: a file
// is read and removed through the held home, and a program is installed where the machine was told it is.
export function doorOf(
    base: Handle,
    given: {
        readonly fails: Error | undefined;
        readonly home: string;
        readonly installed: readonly string[];
        readonly name: string;
    },
): Handle {
    const { fails, home, installed, name } = given;
    return {
        ...shut(name, base),
        installed: async (_context, path) => {
            if (home === '') {
                return await Promise.resolve(unheld(name));
            }
            return await Promise.resolve(installed.includes(path));
        },
        installedEach: async (_context, paths) => {
            if (home === '') {
                return await Promise.resolve(unheld(name));
            }
            return await Promise.resolve(
                new Map(paths.map((path) => [path, installed.includes(path)])),
            );
        },
        read: async (context, folder, file) => {
            const held = await heldAt(name, home, fails);
            return await held.file(context, `${folder}/${file}`);
        },
        readEach: async (context, folder, names) => {
            const held = await heldAt(name, home, fails);
            const found = new Map<string, Uint8Array>();
            for (const one of names) {
                try {
                    found.set(one, await held.file(context, `${folder}/${one}`));
                } catch {
                    continue;
                }
            }
            return found;
        },
        remove: async (context, folder, file) => {
            const held = await heldAt(name, home, fails);
            await held.remove(context, `${folder}/${file}`);
        },
    };
}

// value: what a machine of the kit says it is: its role alone, as a machine the engine never read.
export function roleOnly(guest: boolean): Traits {
    return {
        arch: '',
        distro: '',
        like: [],
        role: guest ? 'guest' : 'host',
        system: '',
        version: '',
    };
}
