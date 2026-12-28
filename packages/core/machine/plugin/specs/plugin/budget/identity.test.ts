import { settled } from '@spwn/test/double';

import { pointed } from '../../../__tests__/plugin/bench.ts';
import { alone, bigWorld, count, plannedBy } from '../../../__tests__/plugin/budget/big.ts';
import type { Bend } from '../../../__tests__/plugin/budget/big.ts';

const systems = ['linux', 'macos'] as const;

// value: how many words of a read of apt come before its names.
const opening = ['apt-cache', ...pointed, 'show', '--no-all-versions'].length;

// value: says yes the first time it is asked, and no after.
function once(): (names: number) => boolean {
    let asked = 0;
    return () => {
        asked += 1;
        return asked === 1;
    };
}

// value: the bytes a run keeps of what a guest prints; it drops the rest and says nothing of it.
const mostKept = 1_048_576;

// value: the ways a machine answers a grouped question that says less than each question asked alone, or says it unclearly.
const bends: Readonly<Record<string, Bend>> = {
    'an answer cut in the middle of a version': (ran) => ({
        ...ran,
        output: ran.output.slice(0, ran.output.lastIndexOf('.')),
    }),
    'an answer past the mebibyte a run keeps': (ran) => ({
        ...ran,
        output: `${'\n'.repeat(mostKept - Math.floor(ran.output.length / 2))}${ran.output}`.slice(
            0,
            mostKept,
        ),
    }),
    'an answer of which half came': (ran) => ({
        ...ran,
        output: ran.output.slice(0, Math.floor(ran.output.length / 2)),
    }),
    'an answer that holds another package': (ran) => ({
        ...ran,
        output: `Package: other\nVersion: 9\n\n${ran.output}`,
    }),
    'an answer that lists each name twice': (ran) => ({
        ...ran,
        output: ran.output.replaceAll(/\[(?<all>\{.*?\})\]/gu, '[$<all>,$<all>]'),
    }),
    'an answer of other versions that says it failed': (ran) => ({
        exit: 100,
        output: ran.output.replaceAll(/\b[12]\.0\b/gu, '9.9'),
    }),
    'a line of a greeting before the answer': (ran) => ({ ...ran, output: `0\n${ran.output}` }),
    'an empty answer that says it went well': () => ({ exit: 0, output: '' }),
    'a command that never answered': () => {
        throw new Error('the connection was lost');
    },
    'a run ended by a signal': (ran) => ({ exit: -1, output: ran.output }),
    'statuses that say no probe was made': (ran) => ({
        ...ran,
        output: ran.output.replaceAll(/^1$/gmu, '2'),
    }),
};

// invariant: a question asked with others is answered as it is asked alone, or is asked alone: the plan never depends
// on how its reads were grouped, nor on a grouped answer that is cut, partial or unclear.
describe('identity', () => {
    afterEach(settled);

    test.each(systems)('on %s the plan is the one read name by name', async (system) => {
        // Given - the same machine twice, one that answers no grouped question
        const [together, single] = [bigWorld(system), bigWorld(system, alone)];

        // When - the file is planned on each
        const [one, other] = [await plannedBy(together), await plannedBy(single)];

        // Then - the same steps in the same order, of every plugin, from a third of the commands
        expect(one).toStrictEqual(other);
        expect(JSON.stringify(one).match(/ for @big\//gu)?.length).toBeGreaterThan(40);
        expect(single.dev.ran.length).toBeGreaterThan(together.dev.ran.length * 2);
    });

    test.each(
        systems.flatMap((system) => Object.keys(bends).map((bend) => [system, bend] as const)),
    )('on %s, %s changes nothing of the plan', async (system, bend) => {
        // Given - the machine as it is, and one whose grouped answers are bent
        const [whole, bent] = [bigWorld(system, alone), bigWorld(system, bends[bend])];

        // Then - one plan
        const [one, other] = [await plannedBy(bent), await plannedBy(whole)];
        expect(one).toStrictEqual(other);
    });

    test('a name its manager does not hold is refused as it is alone, and found in few reads', async () => {
        // Given - an archive that holds every name but one
        const [together, single] = [bigWorld(), bigWorld('linux', alone)];
        for (const { dev } of [together, single]) {
            dev.unknown.add('deb-13');
            dev.fails.add(`apt-cache ${pointed.join(' ')} show --no-all-versions deb-13`);
        }

        // When - the file is planned on each
        const [one, other] = [await plannedBy(together), await plannedBy(single)];

        // Then - the same refusal, which names it
        expect(one).toStrictEqual(other);
        expect(one).toContain('apt holds no package named exactly "deb-13"');
        expect(count(together.dev.ran, 'apt-cache')).toBeLessThanOrEqual(16);
    });

    // invariant: a grouped read is there to ask less: when it finds nothing it costs a question or two, never one a name.
    test('a file of which no name is held is refused in no more questions than two past those of each alone', async () => {
        // Given - an archive that holds none of the names, and refuses each read of one
        const [together, single] = [bigWorld(), bigWorld('linux', alone)];
        for (const { dev } of [together, single]) {
            dev.fails.add('apt-cache');
        }

        // When - the file is planned on each
        const [one, other] = [await plannedBy(together), await plannedBy(single)];

        // Then - the same refusal
        expect(one).toStrictEqual(other);
        expect(one).toContain('apt holds no package named exactly');
        expect(count(together.dev.ran, 'apt-cache')).toBeLessThanOrEqual(3);
    });

    test.each(systems)(
        'on %s a manager whose reads of several names all fail costs no question more',
        async (system) => {
            // Given - a machine that fails every grouped read, and one that says it cannot run them
            const failing = bigWorld(system, () => ({ exit: 100, output: '' }));
            const single = bigWorld(system, alone);

            // When - the file is planned on each
            const [one, other] = [await plannedBy(failing), await plannedBy(single)];

            // Then - the same plan, for no more questions
            expect(one).toStrictEqual(other);
            expect(failing.dev.ran.length).toBeLessThanOrEqual(single.dev.ran.length);
        },
    );

    // invariant: a failed read of several names is halved, never asked again name by name, while halves answer.
    test.each([
        ['every read of more than ten names', (names: number) => names > 10, 14],
        ['one read of several names', once(), 8],
    ] as const)(
        'a manager that fails %s gives the same plan in a few reads',
        async (_what, fails, most) => {
            // Given - an archive that holds every name and fails those reads, and one read name by name
            const failing = bigWorld('linux', (ran, words) =>
                words[0] === 'apt-cache' && fails(words.length - opening)
                    ? { exit: 100, output: '' }
                    : ran,
            );
            const single = bigWorld('linux', alone);

            // When - the file is planned on each
            const [one, other] = [await plannedBy(failing), await plannedBy(single)];

            // Then - the same plan, from a fraction of the reads
            expect(one).toStrictEqual(other);
            expect(count(single.dev.ran, 'apt-cache')).toBeGreaterThan(60);
            expect(count(failing.dev.ran, 'apt-cache')).toBeLessThanOrEqual(most);
        },
    );

    // invariant: a manager is read in one language, whatever the machine speaks, alone or with others.
    test.each(
        systems.flatMap((system) => [
            { how: 'together', system, bend: undefined },
            { how: 'alone', system, bend: alone },
        ]),
    )('on $system each name asked $how is asked in the C locale', async ({ bend, system }) => {
        // Given - a machine that keeps the very words it is handed
        const big = bigWorld(system, bend);
        const { run } = big.dev;
        const asked: string[] = [];
        Object.defineProperty(big.dev, 'run', {
            value: async (...given: Parameters<typeof run>) => {
                asked.push(given.slice(1).map(String).join(' '));
                return await run(...given);
            },
        });

        // When - the file is planned
        await plannedBy(big);

        // Then - every question about a name opens with the locale
        const names = asked.filter((line) => /apt-cache|brew info|bun pm view|latest /u.test(line));
        expect(names.length).toBeGreaterThan(2);
        expect(names.filter((line) => !line.startsWith('/usr/bin/env LC_ALL=C '))).toStrictEqual(
            [],
        );
    });

    test('a manager that is not there is refused as it is alone, and is not asked again for each name', async () => {
        // Given - an Ubuntu whose apt-cache is missing
        const [together, single] = [bigWorld(), bigWorld('linux', alone)];
        for (const { dev } of [together, single]) {
            const { run } = dev;
            Object.defineProperty(dev, 'run', {
                value: async (...given: Parameters<typeof run>) => {
                    const ran = await run(...given);
                    return given.includes('/usr/bin/apt-cache') ? { exit: 127, output: '' } : ran;
                },
            });
        }

        // When - the file is planned on each
        const [one, other] = [await plannedBy(together), await plannedBy(single)];

        // Then - the same refusal, in two questions
        expect(one).toStrictEqual(other);
        expect(one).toContain('apt holds no package named exactly');
        expect(count(together.dev.ran, 'apt-cache')).toBeLessThanOrEqual(4);
    });
});
