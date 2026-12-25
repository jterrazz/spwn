import { refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';

export const tooBig = new Mode({
    code: 'machine.too-big',
    repair: 'pack it into one file, which is copied whatever its size, or put it in a folder shared with the machine',
    type: refused,
    when: 'the folder is bigger than a copy carries, so nothing was copied',
});

export const noRoom = new Mode({
    code: 'machine.no-room',
    repair: 'free room on that disk, then copy it again',
    type: refused,
    when: 'the disk it lands on has no room for it, so nothing was copied and what was there is untouched',
});
