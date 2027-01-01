import type { Reads } from '../../../kernel/call/call.ts';
import { explained, validation } from './documents.ts';
import type { Explained, Validation } from './documents.ts';
import { explainInput, validateInput } from './inputs.ts';
import { badExtends, badFile, followsNone, invalid, noFile, noKey, unreadable } from './modes.ts';

export const explain: Reads<typeof explainInput, Explained> = {
    answers: explained,
    errors: [noFile, badFile, unreadable, followsNone, badExtends, noKey],
    example: 'machinefile explain greeting --on dev',
    here: (input) => input.file !== '',
    inputs: explainInput,
    mark: 'reads',
    name: 'machinefile.explain',
    scope: 'never',
    summary:
        'Say each value a Machinefile ends up with, and the file it comes from, and change nothing.',
};

export const validate: Reads<typeof validateInput, Validation> = {
    answers: validation,
    errors: [invalid],
    example: 'machinefile validate machines/laptop.yaml',
    here: () => true,
    inputs: validateInput,
    mark: 'reads',
    name: 'machinefile.validate',
    scope: 'never',
    summary: 'Check each file and its plan for the machine, without running any steps.',
};
