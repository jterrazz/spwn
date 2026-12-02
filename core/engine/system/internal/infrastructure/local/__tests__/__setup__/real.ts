import { guest, guestMarker } from '@spwn/emulate/shim';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { realKernel } from '../../kernel.ts';
import { ending } from './ending.ts';
import { ground } from './ground.ts';
import type { Ground } from './ground.ts';

// value: the way a test is given the ground of a kernel: a call, since each test has a world of its own.
export type Open = () => Promise<Ground>;

// value: a ground a test opened, and what ends it.
export type World = { readonly end: () => void; readonly open: Open };

function anotherReal(): ReturnType<typeof realKernel> {
    return realKernel(ending);
}

// value: the user a name is handed to so that it is another's: a number no account of a throwaway guest holds.
const stranger = 4242;

// value: whether a name was handed to the stranger since the last world ended, which then gives its whole ground back.
const handed = { since: false };

function chown(path: string, user: number, flag: '-h' | '-R'): void {
    const told = Bun.spawnSync([
        'sudo',
        '-n',
        'chown',
        flag,
        `${String(user)}:${String(user)}`,
        path,
    ]);
    if (told.exitCode !== 0) {
        throw new Error(
            `${path} could not be handed to ${String(user)}: ${told.stderr.toString()}`,
        );
    }
}

// value: a name of the real kernel's ground made another's, itself and never what a link names, by sudo on the marked
// throwaway guest the real kernel runs on alone; the ground is given back whole when the world ends.
export function strangers(path: string): void {
    chown(path, stranger, '-h');
    handed.since = true;
}

// value: the real kernel's world: folders of the host's own under its temporary folder, taken away when it ends.
export function real(): World {
    const bases: string[] = [];
    return {
        end: () => {
            if (handed.since) {
                handed.since = false;
                for (const base of bases) {
                    chown(base, process.getuid?.() ?? 0, '-R');
                }
            }
            for (const base of bases) {
                Bun.spawnSync(['chmod', '-R', 'u+rwx', base]);
                rmSync(base, { force: true, recursive: true });
            }
        },
        open: async () => {
            const made = mkdtempSync(join(tmpdir(), 'spwn-k-'));
            const base = realpathSync(made);
            bases.push(base);
            return await ground(anotherReal(), base, true, anotherReal);
        },
    };
}

// value: whether this host is a marked throwaway guest, where the real kernel's folders may be the host's.
export const marked = guest(guestMarker);

// invariant: a test of what only the real kernel holds (another owner, a pipe, a hard link out of the ground, case
// folded and normalised names, the memory of the process) runs on the real kernel alone, where the host says it is a
// marked throwaway guest, and composes no emulated machine: the emulator refuses a name of another owner until cases
// prove it, and such a test awaits the host's own I/O and timers, which no emulated clock may wait on.
export function realKernels(): readonly (readonly ['real', Open])[] {
    const worlds: World[] = [];
    afterEach(() => {
        for (const world of worlds.splice(0)) {
            world.end();
        }
    });
    return (marked ? [real] : []).map((make) => [
        'real',
        async () => {
            const world = make();
            worlds.push(world);
            return await world.open();
        },
    ]);
}
