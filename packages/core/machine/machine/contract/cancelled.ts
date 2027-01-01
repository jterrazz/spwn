import { refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { Restated } from '../../../kernel/failure/restated.ts';
import { closedPath, noRoom, sourceChanged, tooBig } from './big.ts';
import { unreached } from './modes.ts';

// invariant: a copy is told as cancelled only when it took no name: one that had taken its place is answered as done.
export const cancelledCopy = new Mode({
    code: 'machine.copy-cancelled',
    repair: 'copy it again when you want it',
    type: refused,
    when: 'the copy was cancelled before it took its place, so what was there is untouched',
});

// value: a cancelled copy whose machine did not say how it ended.
export const unknownCopy = new Mode({
    code: 'machine.copy-unknown',
    repair: 'look at the destination before you copy again',
    type: refused,
    when: 'the copy was cancelled and its machine did not say in time whether it had already taken its place',
});

// value: a machine that was reached, then lost before its copy ended: its subject says what was seen of it.
export const lost = new Restated(unreached, {
    repair: 'copy it again once `spwn machines list` shows the machine as running',
    when: 'the machine was lost during the copy',
});

// value: what stops a copy on its way, or before it begins.
export const uncopied = [
    unreached,
    cancelledCopy,
    unknownCopy,
    tooBig,
    sourceChanged,
    noRoom,
    closedPath,
];
