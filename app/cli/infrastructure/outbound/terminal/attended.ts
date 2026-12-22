import { questions } from '@spwn/core';
import type { createSystem } from '@spwn/core/engine/system';
import type { Input } from '@spwn/core/kernel/call/call';
import type { Program } from '@spwn/core/kernel/command/command';
import { preferences } from '@spwn/core/kernel/configuration/place';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { dirname, join } from 'node:path';

import type { Question } from '../../../application/gateway/terminal.ts';

// value: what a command that needs the person at this terminal is composed on: the home, the folder of this channel's
// state, empty with no home to place it, the system that opens the door, the program whose calls are asked again, and
// the editor the configuration names.
type Given = {
    readonly editor: (context: Context) => Promise<string>;
    readonly home: string;
    readonly program: Program;
    readonly state: string;
    readonly system: ReturnType<typeof createSystem>;
};

// invariant: the preferences are the owner's file under the home alone, and with no home there is none to edit. Only
// its folder is made, through the one door, when the owner asks to edit it.
export function attended(given: Given): {
    readonly editor: (context: Context) => Promise<string>;
    readonly inputs: (call: string) => readonly Input[];
    readonly preferences: string;
    readonly prepare: (context: Context) => Promise<void>;
    readonly questions: readonly Question[];
} {
    const { editor, home, program, state, system } = given;
    const file = preferences();
    return {
        editor,
        inputs: (name) =>
            program.calls.find((call) => call.meta().name === name)?.meta().inputs ?? [],
        preferences: state === '' ? '' : join(home, file),
        prepare: async (context) => {
            const told = (await system.standing(state, home)) ?? (await system.opened(state, home));
            if ('refused' in told) {
                throw new Error(told.refused);
            }
            const files = await told.local.files(home);
            await files.private(context, dirname(file));
        },
        questions,
    };
}
