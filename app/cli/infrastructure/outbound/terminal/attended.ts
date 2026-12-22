import { questions } from '@spwn/core';
import type { Input } from '@spwn/core/kernel/call/call';
import type { Program } from '@spwn/core/kernel/command/command';
import { preferences } from '@spwn/core/kernel/configuration/place';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { dirname, join } from 'node:path';

import type { Opening, Question } from '../../../application/gateway/terminal.ts';
import { strayed, written } from '../desktop/preferred.ts';
import type { Own } from '../desktop/preferred.ts';
import type { Files } from '../uses/uses.ts';

// value: what a command that needs the person at this terminal is composed on: the home, the folder of this channel's
// state, empty with no home to place it, the door on the home, the program whose calls are asked again, the
// editor that opens, and the folder the command is typed in.
type Given = Own & {
    readonly editor: (context: Context) => Promise<Opening>;
    readonly files: () => Promise<Files>;
    readonly folder: string;
    readonly program: Program;
    readonly state: string;
};

// value: the refusal of a sign-in held at a terminal, which a person being there answers, as the program declares it.
export function standing({ calls }: Pick<Program, 'calls'>): readonly Question[] {
    return calls
        .map((call) => call.meta())
        .filter((meta) => meta.name === 'accounts.sign-in')
        .flatMap((meta) => meta.errors.filter((mode) => mode.code === 'accounts.needs-terminal'))
        .map((refused) => ({ call: 'accounts.sign-in', input: 'attended', refused }));
}

// invariant: the preferences are the owner's file under the home alone, and with no home there is none to edit. Only
// its folder is made, through the one door, when the owner asks to edit it.
export function attended(given: Given): {
    readonly editor: (context: Context) => Promise<Opening>;
    readonly inputs: (call: string) => readonly Input[];
    readonly preferences: string;
    readonly prepare: (context: Context) => Promise<void>;
    readonly questions: readonly Question[];
    readonly saved: () => Promise<string | undefined>;
    readonly strayed: (key: string) => Promise<boolean>;
} {
    const { editor, files, folder, home, kernel, program, state } = given;
    const file = preferences();
    return {
        editor,
        inputs: (name) =>
            program.calls.find((call) => call.meta().name === name)?.meta().inputs ?? [],
        preferences: state === '' ? '' : join(home, file),
        prepare: async (context) => {
            const door = await files();
            await door.private(context, dirname(file));
        },
        questions: [...questions, ...standing(program)],
        saved: async () => await written(given),
        strayed: async (key) => await strayed(kernel, folder, key),
    };
}
