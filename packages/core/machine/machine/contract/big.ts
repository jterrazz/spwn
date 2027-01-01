import { refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';

export const tooBig = new Mode({
    code: 'machine.too-big',
    repair: 'pack it into one file, which is copied whatever its size, or put it in a folder shared with the machine',
    type: refused,
    when: 'the folder is bigger than a copy carries, so nothing was copied',
});

// value: a file that changed, was cut or went away as it was read: whole at neither instant, and no failure of what runs
// the machines.
export const sourceChanged = new Mode({
    code: 'machine.source-changed',
    repair: 'copy it again once nothing writes to it',
    type: refused,
    when: 'the file changed while it was copied, so nothing was copied and what was there is untouched',
});

export const noRoom = new Mode({
    code: 'machine.no-room',
    repair: 'free room on that disk, then copy it again',
    type: refused,
    when: 'the disk it lands on has no room for it, so nothing was copied and what was there is untouched',
});

export const closedPath = new Mode({
    code: 'machine.closed-path',
    repair: 'copy to or from a place admin may open, like ~/Documents, or change in that machine who may open this one',
    type: refused,
    when: 'the user admin of the machine may not open that path, so nothing was copied and what was there is untouched',
});
