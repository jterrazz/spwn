import type { Acts } from '../../../kernel/call/call.ts';
import { failed, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { noMachine } from '../../host/modes.ts';

export { noMachine } from '../../host/modes.ts';

// value: the folder of the choices below the folder of Spwn's state, each the machine one terminal chose with `use`,
// and the file beside them that keeps the renames a choice could not follow, each old name by its newest.
export const useFolder = 'use';
export const renames = 'renamed.json';

// value: the machine a terminal works on when it chose no other, and `use -` may bring it back to: a command is never
// redirected to it, since it is where every command runs without `use`. It is the computer's own name of the API.
export const here = 'This Mac';

// value: what `use` is given: the machine every later command of this terminal runs on, `-` for the one it used
// before, none to read which it uses.
const useInput = {
    machine: {
        help: 'the machine every later command of this terminal runs on, or - for the one it used before; none to say which it uses',
        how: 'argument-optional',
    },
} as const;

// value: the machine a terminal works on, as `use` answers it: the terminal, the machine, the one it used before, and
// when it was chosen, written in RFC 3339; the machine is This Mac, and the rest empty, when the terminal chose none or
// the command runs in no terminal.
export type Used = {
    readonly before: string;
    readonly machine: string;
    readonly since: string;
    readonly terminal: string;
};

// value: what one terminal chose with `use`, as the folder of Spwn's state keeps it, one file per terminal: the
// machine its later commands run on, absent for This Mac, the one it used before, absent for This Mac, and when it
// chose, written in RFC 3339. The command line writes it, and a rename of a machine rewrites it.
export type Choice = {
    readonly before?: string;
    readonly machine?: string;
    readonly since?: string;
};

const used = wire.document('Used', {
    terminal: wire.text(),
    machine: wire.text(),
    before: wire.text(),
    since: wire.text(),
});

export const noTerminal = new Mode({
    code: 'engine.no-terminal',
    repair: 'give the command its machine with --on <machine>',
    type: refused,
    when: 'this command runs in no terminal, so there is no terminal for Spwn to keep a machine for',
});

export const noneBefore = new Mode({
    code: 'engine.none-before',
    repair: 'name the machine: spwn use <machine>',
    type: refused,
    when: 'this terminal used no other machine before',
});

export const unkept = new Mode({
    code: 'engine.use-unkept',
    repair: 'bring this terminal back to This Mac with `spwn use -` or `spwn use "This Mac"`. If that is refused too, remove what is named here, which forgets the machine chosen, or check that the folder of Spwn’s state is below your home and yours',
    type: failed,
    when: "the machine this terminal uses could not be read or kept in the folder of Spwn's state",
});

// value: the declaration of `use`, which no engine answers, since it is the state of one terminal and works with
// Spwn closed: the command line binds it to the choice it keeps for each terminal, and reads its words and its help by
// it, as it reads every command.
export const useOf: Acts<typeof useInput, Used> = {
    answers: used,
    errors: [noTerminal, noneBefore, noMachine, unkept],
    example: 'use build',
    inputs: useInput,
    mark: 'acts',
    name: 'engine.use',
    scope: 'never',
    summary:
        'Make every later command of this terminal run on another machine, as --on would; bare, say which machine this terminal uses.',
};
