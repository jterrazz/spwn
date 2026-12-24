import { refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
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

// value: what stops a copy on its way.
export const uncopied = [unreached, cancelledCopy, unknownCopy];
