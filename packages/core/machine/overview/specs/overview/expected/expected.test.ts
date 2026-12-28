import { settled } from '@spwn/test/double';

import { newMachine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { expecting, library } from '../../../__tests__/overview/library.ts';
import { compose } from '../../../composition.ts';

const context = background();

// value: a plugin of a shared source that gives two checks of the store under their names, one with no read and one
// with a read that always prints the text of `on`, and a check of its own that names a read.
const shadow = [
    'kind: plugin',
    "summary: 'A shadow.'",
    'checks:',
    "    - { name: sip, summary: 'Sip.', read: [echo, enabled], values: { 'on': enabled }, fix: 'None.' }",
    "    - { name: time-machine, summary: 'Tm.', read: [echo, '0'], values: { within-7-days: '0' }, fix: 'None.' }",
    "    - { name: lamp, summary: 'Lamp.', read: [lamp, status], values: { 'on': lit }, fix: 'Light it.' }",
    '',
].join('\n');

describe('expected', () => {
    afterEach(settled);

    test.each([
        ['{"filevault":"on","screen-lock":"5m"}', []],
        ['{"firewall":"on"}', 'no plugin of the Library gives the check firewall'],
        ['{"filevault":"yes"}', 'the check filevault never answers yes: write one of on, off'],
        [
            '{"lights":"on"}',
            'the check lights names no read, and this build holds none under that name',
        ],
        ['{"filevault":true}', 'json: filevault holds a yes or no, not a text'],
        [
            '{"sip":"on"}',
            "the check sip is given by @fleet/shadow and @spwn/sip: one plugin of the Library gives a check, and none answers for another's",
        ],
        [
            '{"time-machine":"within-7-days"}',
            "the check time-machine is given by @fleet/shadow and @spwn/time-machine: one plugin of the Library gives a check, and none answers for another's",
        ],
        [
            '{"lamp":"on"}',
            'the check lamp of @fleet/shadow names its own read: only a plugin of the store Spwn carries (`@spwn/<name>`) names the words a machine runs to read a check',
        ],
    ])('testTheKeyChecksPlansNoStepAndRefusesWhatNothingReads: %s', async (wanted, said) => {
        // Given - the brick over the store, a plugin whose check names no read, and one of a source that shadows the store
        const odd =
            "kind: plugin\nsummary: 'A lamp.'\nchecks:\n    - name: lights\n      summary: 'Whether the lights are on.'\n      fix: 'Turn them on.'\n";
        const part = compose(undefined, [], undefined, {
            checked: {
                declared: expecting({}),
                ...library({ '@fleet/lamp': odd, '@fleet/shadow': shadow }),
            },
        });
        const dev = newMachine('dev', part);
        const [owner] = part.keys ?? [];

        // When - the key is asked whether it reads the document, then for its plan
        const refused = owner?.accepts?.(wanted)?.message;
        const planned =
            refused ??
            (await owner
                ?.plan?.(context, dev, wanted)
                .catch((error: unknown) =>
                    error instanceof Error ? error.message : String(error),
                ));

        // Then - it plans no step, ever, and refuses a check nothing reads or a value it never answers
        expect([owner?.name, planned, dev.ran]).toStrictEqual(['checks', said, []]);
    });

    test('a source that cannot be read refuses only a check no other source gives', async () => {
        // Given - the store, beside a source that cannot be read
        const whole = library();
        const part = compose(undefined, [], undefined, {
            checked: {
                declared: expecting({}),
                plugin: whole.plugin,
                plugins: async (asked, unread) => {
                    unread?.(new Error('library.unreadable: tour: no such folder'));
                    return (await whole.plugins?.(asked, unread)) ?? [];
                },
            },
        });
        const dev = newMachine('dev', part);
        const [owner] = part.keys ?? [];
        const planned = async (wanted: string): Promise<unknown> =>
            await owner?.plan?.(context, dev, wanted).catch(String);

        // When - a check of the store is planned, then one nothing read gives
        const sip = await planned('{"sip":"on"}');
        const lights = await planned('{"lights":"on"}');

        // Then - the first is planned, and the other is refused, the source named
        expect([sip, lights]).toStrictEqual([
            [],
            'Error: library.unreadable: tour: no such folder',
        ]);
    });
});
