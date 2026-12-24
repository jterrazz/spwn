import { refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';

// invariant: a machine that runs nothing is stopped, and starts, or is not made yet, and has nothing to start.
export const notRunning = new Mode({
    code: 'machine.not-running',
    repair: 'start it with `spwn machines start <machine>`, then run it again',
    resting: 'stopped',
    type: refused,
    when: 'the machine is stopped, and only a running machine runs a command',
});

export const unmade = new Mode({
    code: 'machine.unmade',
    repair: 'wait until it is made; if its make failed, delete it with `spwn machines delete <machine>`, then make it with `spwn machines create <machine>`',
    resting: 'unmade',
    type: refused,
    when: 'the machine is not made yet, so nothing runs on it',
});

export const idle = [notRunning, unmade];
