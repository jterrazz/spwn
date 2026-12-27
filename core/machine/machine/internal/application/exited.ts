import { held } from '../../../../kernel/failure/failure.ts';
import { unreached } from '../../contract/modes.ts';
import { crammed } from '../domain/copy.ts';
import type { Said } from './gateway/guest.ts';

// value: a step that ran in the machine and exited other than zero, with what it said on its errors, and whether that
// is that its disk has no room.
export class ExitedError extends Error {
    readonly full: boolean;
    override readonly name = 'ExitedError';

    constructor(program: string, said: Said) {
        super(`${program} exited ${String(said.exit)}: ${said.errors.trim()}`);
        this.full = crammed(said.errors);
    }
}

// value: whether a step of an update was refused because the disk of the machine has no room, by the machine's own
// words: a program put in place that could not be put back is another failure, whatever its words.
export function hadNoRoom(error: unknown): boolean {
    const failed = held(error);
    const why = failed?.unwrap();
    return failed?.mode.code === unreached.code && why instanceof ExitedError && why.full;
}
