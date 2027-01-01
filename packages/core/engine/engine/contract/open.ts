import type { Acts } from '../../../kernel/call/call.ts';
import { wire } from '../../../kernel/schema/schema.ts';

const openInput = {
    background: { help: 'open without showing the window, the menu bar only', how: 'switch' },
} as const;

// value: the declaration of `open`, which no engine answers, since no engine runs before it: the command line binds
// it to the start of the desktop app, and reads its words, its switch and its help by it, as it reads every command.
export const openOf: Acts<typeof openInput, Readonly<Record<never, never>>> = {
    answers: wire.document('NoInput', {}),
    errors: [],
    example: 'open --background',
    inputs: openInput,
    mark: 'acts',
    name: 'engine.open',
    scope: 'never',
    summary: 'Open Spwn: the app starts, and with it everything the command line needs.',
};
