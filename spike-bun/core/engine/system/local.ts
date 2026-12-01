import { lstat, readFile, unlink } from 'node:fs/promises';
import path from 'node:path';

import { ThisMac } from '../../extension/extension.js';
import type { Machine, Released } from '../../extension/extension.js';
import type { Asked } from '../../kernel/confirmation.js';
import { reach, run } from './child.js';
import type { Ran, Room } from './child.js';

// value: the programs a machine is asked for by name, each at the one place the system keeps it.
const installs: Readonly<Record<string, string>> = {
    id: '/usr/bin/id',
    launchctl: '/bin/launchctl',
};

// value: the exit of a shell asked for a program it does not have.
const noProgram = 127;

async function plain(home: string, folder: string, name: string): Promise<string> {
    const at = path.join(home, folder, name);
    if (
        name.includes('/') ||
        !(await lstat(path.join(home, folder))).isDirectory() ||
        !(await lstat(at)).isFile()
    ) {
        throw new Error(`no plain file of one name: ${name}`);
    }
    return at;
}

// invariant: This Mac is asked a program by the whole path the system keeps it at, never by a name looked for; a
// program it does not keep answers as a shell that does not have it. A file of the home is a plain file of one name,
// with no link followed.
export function here(room: Room, held: Released): Machine {
    return {
        installed: async (at: string): Promise<boolean> => await Bun.file(at).exists(),
        name: ThisMac,
        read: async (folder: string, name: string): Promise<Uint8Array> =>
            new Uint8Array(await readFile(await plain(room.home, folder, name))),
        released: (): Released => held,
        remove: async (folder: string, name: string): Promise<void> =>
            await unlink(await plain(room.home, folder, name)),
        run: async (asked: Asked, program: string, ...args: string[]): Promise<Ran> => {
            const at = installs[program];
            if (at === undefined || !(await Bun.file(at).exists())) {
                return { exit: noProgram, output: '' };
            }
            return await run(room, at, args, asked.gone);
        },
    };
}

// invariant: a machine that is not this one is asked through the one pinned ssh, and holds no file this trial reads.
export function far(room: Room, name: string, held: Released): Machine {
    const none = async (): Promise<never> =>
        await Promise.reject(new Error('no door of files to that machine'));
    return {
        installed: async (): Promise<boolean> => await Promise.resolve(false),
        name,
        read: none,
        released: (): Released => held,
        remove: none,
        run: async (asked: Asked, ...command: string[]): Promise<Ran> =>
            await reach(room, name, command, asked.gone),
    };
}
