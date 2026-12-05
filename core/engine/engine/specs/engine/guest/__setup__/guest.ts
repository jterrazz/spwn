import { guest, guestMarker } from '@spwn/test/bin';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { FailureError } from '../../../../../../kernel/failure/failure.ts';
import type { Run } from '../../../../internal/application/door.ts';

// value: a command of the guest run by this computer's own shell as the guest's agent runs it, with the home the
// proof gives as its HOME, or none; every command is written down. A hostile guest runs it as `inGuest` hands it, the
// user's own `~/.local/bin` first in its PATH, in the home as its folder.
export function shell(home: string | undefined, ran: string[][], hostile = false): Run {
    const mine = hostile && home !== undefined;
    return async (_context, command) => {
        ran.push([...command]);
        const done = Bun.spawnSync([...command], {
            ...(mine ? { cwd: home } : {}),
            env: {
                PATH: mine ? `${join(home, '.local', 'bin')}:/usr/bin:/bin` : '/usr/bin:/bin',
                ...(home === undefined ? {} : { HOME: home }),
            },
            stderr: 'pipe',
            stdout: 'pipe',
        });
        return await Promise.resolve({ exit: done.exitCode, output: done.stdout.toString() });
    };
}

// value: the way a proof of another account's file and of another disk is declared: they need root to be laid, so
// they run on a marked throwaway guest alone, where sudo is the guest's.
export const onGuest = guest(guestMarker) ? describe : describe.skip;

// value: what a promise ended with: `kept` when it kept its word, else the code it was refused with.
export async function ended(asked: Promise<unknown>): Promise<string> {
    try {
        await asked;
        return 'kept';
    } catch (error) {
        if (error instanceof FailureError) {
            return error.mode.code;
        }
        throw error;
    }
}

// value: the homes the proofs made, each removed once its test ends.
export const homes: string[] = [];

// value: a home of the proof's own, below this computer's folder of temporary files, by its real path.
export function madeHome(): string {
    const made = mkdtempSync(join(tmpdir(), 'ext-s1-guest-'));
    const home = realpathSync(made);
    homes.push(home);
    mkdirSync(join(home, '.local'), { recursive: true });
    return home;
}

// invariant: every home a test made goes once it ends.
export function cleared(): void {
    for (const home of homes.splice(0)) {
        rmSync(home, { force: true, recursive: true });
    }
}
