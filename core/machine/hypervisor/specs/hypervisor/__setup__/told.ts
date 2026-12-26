import { createHash } from 'node:crypto';

import type { Command, Installed, Ran } from '../../../../../engine/system/contract/local.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { lister } from '../../../internal/infrastructure/tart/home.ts';
import { createTart, own } from '../../../internal/infrastructure/tart/own.ts';
import type { Hosting } from '../../../internal/infrastructure/tart/own.ts';
import type { Tart } from '../../../internal/infrastructure/tart/tart.ts';
import type { Disk } from '../../__setup__/disk.ts';
import { Runner } from '../../__setup__/runner.adapter.ts';
import { realInstalls } from './disk.adapter.ts';
import { binary, data } from './places.ts';

// value: a Mac as a proof hosts `tart` on it: its system, and a wait between two looks of a boot that only lets what is
// pending go first; no run is held to a time.
export const hosting: Hosting = {
    now: () => Date.now(),
    on: 'darwin',
    pace: undefined,
    wait: async () => {
        await Promise.resolve();
    },
};

// value: the first bytes of a program of each system the engine runs on, and of a script.
export const macho = new Uint8Array([0xcf, 0xfa, 0xed, 0xfe]);
export const elf = new Uint8Array([0x7f, 0x45, 0x4c, 0x46]);
export const script = new TextEncoder().encode('#!/b');

// value: the names of the program and of its sum in the engine's folder of data.
export const program = 'tart/tart.app/Contents/MacOS/tart';
export const sumName = 'tart/tart.sum';

// value: the line that lists the guests, and an answer of `tart` with no guest to list and nothing else to say.
export const listing = ['list', '--format', 'json'];

export function none(command: Command): Ran {
    const args = command.args ?? [];
    return args.join(' ') === listing.join(' ')
        ? { errors: '', exit: 0, output: '[]' }
        : { errors: '', exit: 0, output: '' };
}

// value: the adapter of `tart` over a runner whose `tart` answers what the proof says, and the runner.
export function told(
    answers: (command: Command, context: Context) => Promise<Ran> | Ran,
    root = data,
): readonly [Tart, Runner] {
    const runner = new Runner({ [binary]: { answers } });
    return [createTart(runner, root, binary, hosting), runner];
}

// value: each command's arguments, the program left out, but for what was asked of the system about a run under way.
export function argsOf(runner: Runner): readonly (readonly string[])[] {
    return runner
        .asked()
        .filter(({ program: asked }) => asked !== lister)
        .map((command) => command.args ?? []);
}

export function hex(bytes: Uint8Array): string {
    return createHash('sha256').update(bytes).digest('hex');
}

// value: the engine's own `tart` as the door reads it at its place: a Mach-O program that only its owner, the engine's
// account, can change, one file of one folder.
export function ownTart(): Installed {
    return {
        file: { dev: 1n, ino: 42n },
        folder: { dev: 1n, ino: 41n },
        folderOwner: 'self',
        folderPermissions: 0o755,
        head: macho,
        owner: 'self',
        path: binary,
        permissions: 0o755,
    };
}

// value: a disk holding the engine's own `tart` as an install placed it, its sum recorded beside it.
export function sealed(disk: Disk, bytes: Uint8Array = macho): Disk {
    return disk.lay(program, bytes, 0o755).lay(sumName, hex(bytes), 0o600);
}

// value: real installation and seal checks over a scratch root, with the commands answered by a runner.
export async function installedOn(
    folder: Disk,
    files: Disk['files'],
    answers: (command: Command) => Promise<Ran> | Ran,
): Promise<readonly [Tart, Runner]> {
    sealed(folder);
    const runner = new Runner({ [`${folder.root}/${program}`]: { answers } });
    const tart = await own(background(), {
        data: folder.root,
        files,
        hosting,
        installs: realInstalls(),
        runner,
    });
    return [tart, runner];
}
