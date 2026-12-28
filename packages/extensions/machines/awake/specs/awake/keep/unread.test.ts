import { background, newMachine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/test/double';

import {
    answering,
    batt,
    clock,
    kept,
    refusedWith,
    term,
    watching,
} from '../../../__tests__/awake/awake.ts';
import { laptop } from '../../../__tests__/awake/laptop.ts';
import { awake } from '../../../extension.ts';

const zone = 'date +%z';

// value: a program of a Mac that does not say what a Mac's says: its line, what it answers instead, the keep-awake
// asked, and what the refusal names.
type Unread = {
    readonly answers: Error | { readonly exit: number; readonly output: string };
    readonly asked: string;
    readonly line: string;
    readonly want: string;
};

const silent = new Error('the machine does not answer');

const unread: readonly Unread[] = [
    {
        answers: { exit: 1, output: '' },
        asked: '30m',
        line: batt,
        want: '`pmset -g batt` answered exit 1',
    },
    {
        answers: { exit: 0, output: 'Now\n' },
        asked: '30m',
        line: batt,
        want: 'the power manager named no source',
    },
    { answers: silent, asked: '30m', line: clock, want: `its clock: ${silent.message}` },
    {
        answers: { exit: 2, output: '' },
        asked: '30m',
        line: clock,
        want: 'its clock answered exit 2',
    },
    {
        answers: { exit: 0, output: 'noon\n' },
        asked: '30m',
        line: clock,
        want: 'its clock: parsing time "noon" as RFC 3339',
    },
    {
        answers: { exit: 0, output: 'CEST\n' },
        asked: 'until 23:00',
        line: zone,
        want: 'its time zone: parsing time "CEST" as "-0700"',
    },
];

describe('unread', () => {
    afterEach(settled);

    test.each(unread)(
        'a Mac whose `$line` does not answer as a Mac does is not kept awake: $want',
        async ({ answers, asked, line, want }) => {
            // Given - a laptop on its adapter, one of whose programs answers otherwise
            const held = newMachine('mac', awake()).on(laptop(85, false));
            const mac = watching(held, async (context, command) => {
                if (command.join(' ') !== line) {
                    return await held.run(context, ...command);
                }
                if (answers instanceof Error) {
                    throw answers;
                }
                return answers;
            });

            // When - it is asked to stay awake
            const refused = await kept()
                .keep(background(), mac, term(asked))
                .then(answering)
                .catch(refusedWith);

            // Then - refused, the Mac and what it could not read named, and nothing holds it
            expect(refused).toBe(`awake.unreadable: mac: ${want}`);
            expect(mac.holds).toStrictEqual([]);
        },
    );
});
