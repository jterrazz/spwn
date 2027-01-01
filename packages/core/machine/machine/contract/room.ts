import { refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';

export const twoMacs = new Mode({
    code: 'machine.two-macs',
    repair: 'save your work in a macOS guest that runs on this Mac, stop it in Spwn or in the app or account that started it, then start this one again; `spwn machines start <machine> --wait` starts it once one that Spwn runs has stopped',
    type: refused,
    when: 'two macOS guests already run on this Mac, whoever started them, and macOS runs two at most',
});

// value: what a machine may give at most to one it makes: the processors and the memory of the Mac that runs it.
export const overMac = new Mode({
    code: 'machine.over-mac',
    repair: 'ask no more than what this Mac has',
    type: refused,
    when: 'a machine gives one it makes no more processors and no more memory than this Mac has',
});

export const noMemory = new Mode({
    code: 'machine.no-memory',
    repair: 'stop a machine it names with `spwn machines stop <machine>`, then start this one again; or run `spwn machines start <machine> --wait`, which starts it once there is room, or `spwn machines start <machine> --anyway`, which starts it now and may slow this Mac down',
    type: refused,
    when: 'the memory of this Mac has no room for the machine beside those that run',
});
