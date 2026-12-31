import { refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';

export const twoMacs = new Mode({
    code: 'machine.two-macs',
    repair: 'save your work in a macOS guest that runs on this Mac, stop it in Spwn or in the app or account that started it, then start this one again; `spwn machines start <machine> --wait` starts it once one that Spwn runs has stopped',
    type: refused,
    when: 'two macOS guests already run on this Mac, whoever started them, and macOS runs two at most',
});

export const noMemory = new Mode({
    code: 'machine.no-memory',
    repair: 'stop a machine it names with `spwn machines stop <machine>`, then start this one again; or run `spwn machines start <machine> --wait`, which starts it once there is room, or `spwn machines start <machine> --anyway`, which starts it now and may slow this Mac down',
    type: refused,
    when: 'the memory of this Mac has no room for the machine beside those that run',
});
