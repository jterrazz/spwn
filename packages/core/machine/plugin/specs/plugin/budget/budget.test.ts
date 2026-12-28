import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { asOne } from '../../../../../kernel/confirmation/sharing.ts';
import { archiveRead } from '../../../__tests__/plugin/bench.ts';
import { bigWorld, count, parts, plannedBy } from '../../../__tests__/plugin/budget/big.ts';
import { readsOf } from '../../../internal/application/reads.ts';

// invariant: a plan asks a machine as many commands as it has managers and tools of a manager that answers one name at a
// time, never as many as it has plugins, since each command of a guest costs a round trip and an engine read has 30
// seconds.
describe('budget', () => {
    afterEach(settled);

    test('a big file is planned within its budget of commands, no question asked twice and few at once', async () => {
        // Given - an Ubuntu, and a file of 67 plugins, half of them under a pack
        const big = bigWorld();

        // When - both of its keys are planned
        const planned = await plannedBy(big);

        // Then - one question of each kind, one per tool mise and Bun answer alone, and none twice
        const { ran } = big.dev;
        expect(planned).not.toBeTypeOf('string');
        expect({
            bun: count(ran, 'bun pm view'),
            dpkg: count(ran, 'dpkg-query'),
            dry: count(ran, 'apt-get -o'),
            mise: count(ran, 'mise -C / latest'),
            names: count(ran, 'apt-cache'),
            probes: count(ran, '/bin/sh -c while') + count(ran, '/bin/sh -c command'),
            refresh: count(ran, archiveRead.update) + count(ran, 'apt-get update'),
        }).toStrictEqual({
            bun: parts.bun.length,
            dpkg: 1,
            dry: 2,
            mise: parts.mise.length,
            names: 2,
            probes: 2,
            refresh: 1,
        });
        expect(ran.length - new Set(ran).size).toBe(0);
        expect(ran.length).toBeLessThanOrEqual(35);
        expect(big.busy.most).toBeLessThanOrEqual(4);
    });

    test('a guest that takes a second to answer each command is planned within the 30 seconds of a read', async () => {
        // Given - the same Ubuntu, whose round trips are counted in place of waited
        const big = bigWorld();

        // When - both keys are planned
        await plannedBy(big);

        // Then - at a second for each trip, 20 seconds at most
        expect(big.busy.trips).toBeLessThanOrEqual(20);
    });

    // invariant: what a plan read serves that plan alone: a handle kept past it asks the machine itself, so no receipt and
    // no apply is ever told what a plan read.
    test('a handle kept past its plan asks the machine itself', async () => {
        // Given - a question asked twice in a plan, through the handle the plan reads by
        const { dev } = bigWorld();
        const listed = ['dpkg-query', '--show', 'deb-1'] as const;
        const kept = await asOne(background(), async (context) => {
            const { machine } = readsOf(context, dev);
            await machine.run(context, ...listed);
            await machine.run(context, ...listed);
            return machine;
        });
        const during = count(dev.ran, 'dpkg-query');

        // When - it is asked twice more once the plan ended
        await kept.run(background(), ...listed);
        await kept.run(background(), ...listed);

        // Then - once in the plan, then each time
        expect([during, count(dev.ran, 'dpkg-query')]).toStrictEqual([1, 3]);
    });

    // invariant: a question that could not be asked is no answer, so the plan that asks it again is told what the machine
    // says then.
    test('a question lost on its way is asked again in the same plan', async () => {
        // Given - a machine whose connection is lost for one question
        const { dev } = bigWorld();
        const { run } = dev;
        let lost = false;
        Object.defineProperty(dev, 'run', {
            value: async (...given: Parameters<typeof run>) => {
                if (!lost) {
                    lost = true;
                    throw new Error('the connection was lost');
                }
                return await run(...given);
            },
        });

        // When - one plan asks it twice
        const answers = await asOne(background(), async (context) => {
            const { machine } = readsOf(context, dev);
            const ask = async (): Promise<number | string> =>
                await machine
                    .run(context, 'bun', 'pm', 'view', 'js-1', '--json')
                    .then((ran) => ran.exit)
                    .catch(String);
            return [await ask(), await ask()];
        });

        // Then - the first is lost, the second answered
        expect(answers).toStrictEqual(['Error: the connection was lost', 0]);
    });

    test('the next plan reads the machine again', async () => {
        // Given - a file planned once
        const big = bigWorld();
        const before = await plannedBy(big);
        const asked = big.dev.ran.length;

        // When - the archive moves a version and the file is planned again
        big.dev.archive.set('deb-1', '2.0');
        const after = await plannedBy(big);

        // Then - the plan names the new version, from as many commands
        expect(JSON.stringify(before)).toContain('deb-1=1.0');
        expect(JSON.stringify(after)).toContain('deb-1=2.0');
        expect(big.dev.ran).toHaveLength(asked * 2);
    });
});
