import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background, recordedTarget } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { compose } from '../../../composition.ts';
import { strange, unproved } from '../../../contract/rules.ts';

const context = background();

// value: a throwaway the night looks at: old enough to go when it is proved, left when it is not.
function bench(id: string, name: string, manual: boolean, other = false) {
    return {
        completed: '2020-01-01T00:00:00.001Z',
        eligible: !manual,
        ephemeral: true,
        id,
        image: 'base',
        made: '2020-01-01T00:00:00Z',
        manual,
        name,
        other,
        stopped: !manual,
    };
}

// value: a night of the clean-up over those machines: the ones it deleted, and what its line of the journal holds.
async function night(machines: readonly ReturnType<typeof bench>[]) {
    const lines: object[] = [];
    const gone: string[] = [];
    const said: string[] = [];
    const { actions, calls } = compose(inProcess(), {
        keep: async (on, call, ended) => {
            const told = from(ended);
            const failure =
                ended === undefined ? {} : { code: told.mode.code, subject: told.subject };
            said.push(told.said());
            lines.push({ call, target: recordedTarget(on), ...failure });
        },
        lines: async () => await Promise.resolve([]),
    });
    const enable = calls.find((one) => one.meta().name === 'rules.enable');
    await enable?.invoke(given(context), '{"rule":"old-benches"}');
    await actions
        .night(context, {
            alone: () => () => undefined,
            at: new Date(2026, 11, 13, 3),
            creation: async () => await Promise.resolve('this-mac'),
            differs: async () => await Promise.resolve(false),
            free: async () => undefined,
            host: true,
            hour: async () => await Promise.resolve('03:00'),
            images: async () => await Promise.resolve([]),
            machines: async () => await Promise.resolve(machines),
            remove: async ({ id }) => {
                gone.push(id);
            },
            security: async () => undefined,
        })
        .catch(() => undefined);
    return { gone, lines, said };
}

describe('doubted', () => {
    test('a clean-up that leaves machines names each in its failure, and says in its line that there are more', async () => {
        // Given - one proved throwaway between two that are not
        const machines = [
            bench('box', 'Build Box', true),
            bench('old', 'Old', false),
            bench('lab', 'Lab', true),
        ];

        // When - the night cleans up
        const { gone, lines } = await night(machines);

        // Then - the proved one went, and the line says which to look at first
        expect(gone).toStrictEqual(['old']);
        expect(lines).toStrictEqual([
            {
                call: 'machines.cleanup',
                code: 'rules.machine-unproved',
                subject: 'Build Box, Lab',
                target: 'Build Box and 1 other',
            },
        ]);
    });

    test('a clean-up that leaves none names none', async () => {
        // Given - one proved throwaway
        const machines = [bench('old', 'Old', false)];

        // When - the night cleans up
        const { gone, lines } = await night(machines);

        // Then - it went, and the line holds no machine
        expect(gone).toStrictEqual(['old']);
        expect(lines).toStrictEqual([{ call: 'machines.cleanup', target: undefined }]);
    });

    test.each([
        [['Build Box'], 'Build Box'],
        [['Build Box', 'Lab', 'Old'], 'Build Box and 2 others'],
        [['b'.repeat(64), 'Lab'], `${'b'.repeat(51)}… and 1 other`],
    ])('a line about %j says %s', async (names, says) => {
        // Given - that many throwaways nothing proves
        const machines = names.map((name, at) => bench(`m${at}`, name, true));

        // When - the night cleans up
        const { lines } = await night(machines);

        // Then - one name is never taken for the only one, and the line stays within what the journal keeps
        expect(lines).toMatchObject([{ subject: names.join(', '), target: says }]);
        expect(Array.from(says).length).toBeLessThanOrEqual(64);
    });

    test('one whose guest is another is never told to be deleted, alone or beside a doubtful one', async () => {
        // Given - Lab, whose name another machine has, and Build Box, which nothing proves
        const lab = bench('lab', 'Lab', true, true);
        const box = bench('box', 'Build Box', true);

        // When - the night cleans up over Lab alone, then over both
        const [alone, both] = [await night([lab]), await night([lab, box])];

        // Then - each case has its own failure, and both together name the doubtful one first and say each with why
        expect(alone.lines).toMatchObject([
            { code: 'rules.machine-not-ours', subject: 'Lab', target: 'Lab' },
        ]);
        expect(both.lines).toMatchObject([
            {
                code: 'rules.machine-unproved',
                subject: 'Build Box, Lab',
                target: 'Build Box and 1 other',
            },
        ]);
        expect(both.said).toStrictEqual([`${unproved.when}: Build Box; ${strange.when}: Lab`]);
    });

    test('one whose guest is gone is forgotten with no word of a failure', async () => {
        // Given - a throwaway whose guest is known to be gone
        const one = {
            ...bench('box', 'Build Box', false),
            eligible: false,
            gone: true,
            stopped: false,
        };

        // When - the night cleans up
        const { gone, lines } = await night([one]);

        // Then - it goes, and the line of the night holds no failure
        expect([gone, lines.map((line) => 'code' in line)]).toStrictEqual([['box'], [false]]);
    });
});
