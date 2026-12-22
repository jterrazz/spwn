import { settled } from '@spwn/test/double';

import { pointed } from '../__setup__/bench.ts';
import { bigWorld, parts, plannedBy } from './__setup__/big.ts';

// value: how many of the commands a machine ran open with the words given.
function count(ran: readonly string[], opening: string): number {
    return ran.filter((line) => line.startsWith(opening)).length;
}

// invariant: a plan asks a machine as many commands as it has managers and tools of a manager that answers one name at a
// time, never as many as it has plugins, since each command of a guest costs a round trip and an engine read has 30
// seconds (lot plan-speed, 2026-12-22).
describe('budget', () => {
    afterEach(settled);

    test('a big file is planned within its budget of commands, no question asked twice and few at once', async () => {
        // Given - an Ubuntu, and a file of 59 plugins, half of them under a pack
        const big = bigWorld();

        // When - both of its keys are planned
        const planned = await plannedBy(big);

        // Then - one question of each kind, one per tool mise and Bun answer alone, and none twice
        const { ran } = big.dev;
        expect(typeof planned).not.toBe('string');
        expect({
            archive: count(ran, 'mktemp') + count(ran, 'mkdir') + count(ran, 'rm '),
            bun: count(ran, 'bun pm view'),
            dpkg: count(ran, 'dpkg-query'),
            mise: count(ran, 'mise -C / latest'),
            names: count(ran, 'apt-cache'),
            probes: count(ran, '/bin/sh -c while') + count(ran, '/bin/sh -c command'),
            refresh: count(ran, 'apt-get'),
        }).toStrictEqual({
            archive: 3,
            bun: parts.bun.length,
            dpkg: 2,
            mise: parts.mise.length,
            names: 2,
            probes: 2,
            refresh: 1,
        });
        expect(ran.length - new Set(ran).size).toBe(0);
        expect(ran.length).toBeLessThanOrEqual(38);
        expect(big.busy.most).toBeLessThanOrEqual(4);
    });

    test('a guest that takes a second to answer each command is planned within half the 30 seconds of a read', async () => {
        // Given - the same Ubuntu, whose round trips are counted in place of waited
        const big = bigWorld();

        // When - both keys are planned
        await plannedBy(big);

        // Then - at a second for each trip, 15 seconds at most
        expect(big.busy.trips).toBeLessThanOrEqual(15);
    });

    test('the plan is the one read name by name, its steps, their order and their words', async () => {
        // Given - the same Ubuntu twice, one that answers no question about several names at once
        const [together, alone] = [bigWorld(), bigWorld(true)];

        // When - the file is planned on each
        const [one, other] = [await plannedBy(together), await plannedBy(alone)];

        // Then - the same plan, of every plugin
        expect(one).toStrictEqual(other);
        expect(JSON.stringify(one).match(/ for @big\//gu)?.length).toBeGreaterThan(40);
        expect(alone.dev.ran.length).toBeGreaterThan(together.dev.ran.length * 3);
    });

    test('a name its manager no longer holds is refused as it was alone, and found in few reads', async () => {
        // Given - an archive that holds every name but one
        const [together, alone] = [bigWorld(), bigWorld(true)];
        for (const { dev } of [together, alone]) {
            dev.unknown.add('deb-13');
            dev.fails.add(`apt-cache ${pointed.join(' ')} show --no-all-versions deb-13`);
        }

        // When - the file is planned on each
        const [one, other] = [await plannedBy(together), await plannedBy(alone)];

        // Then - the same refusal, which names it, and the archive asked by halves
        expect(one).toStrictEqual(other);
        expect(one).toContain('apt holds no package named exactly "deb-13"');
        expect(count(together.dev.ran, 'apt-cache')).toBeLessThanOrEqual(14);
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
        expect(big.dev.ran.length).toBe(asked * 2);
    });
});
