import type { Reads } from '../../../kernel/call/call.ts';
import { refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { wire } from '../../../kernel/schema/schema.ts';

// value: what `completion` is given: the shell whose script it prints.
const completionInput = {
    shell: { help: 'the shell the script is for: zsh, bash or fish', how: 'argument' },
} as const;

export const noShell = new Mode({
    code: 'engine.no-shell',
    repair: 'name zsh, bash or fish',
    type: refused,
    when: 'no script of completion is written for this shell',
});

// value: the declaration of `completion`, which no engine answers: the command line binds it to the script it writes
// from the declaration of every command, and reads its words, its argument and its help by it, as it reads every
// command.
export const completionOf: Reads<typeof completionInput, Readonly<Record<never, never>>> = {
    answers: wire.document('NoInput', {}),
    errors: [noShell],
    example: 'completion zsh',
    inputs: completionInput,
    mark: 'reads',
    name: 'engine.completion',
    scope: { needs: 'machines:view', tells: () => ({}) },
    summary:
        "Print the script that makes Tab complete Spwn's commands and their options in your shell; add it to your shell yourself, since Spwn edits no file of yours.",
};
