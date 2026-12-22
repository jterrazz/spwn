import { settled } from '@spwn/test/double';

import { wordsOf } from '../../../../../engine/specs/extensiontest/__setup__/spoken.ts';
import { withDocuments } from '../../../../../extension/filed.ts';
import type { Prepared } from '../../../../../extension/key.ts';
import type { Ran } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { asOne } from '../../../../../kernel/confirmation/sharing.ts';
import { readsOf } from '../../../internal/application/reads.ts';
import { pointed } from '../__setup__/bench.ts';
import { inWorld } from '../__setup__/store.ts';

function plugin(app: string, more = ''): string {
    return `kind: plugin\nsummary: 'One.'\n${more}app:\n${app}`;
}

function numbered(count: number, of: (at: string) => readonly [string, string]) {
    return Array.from({ length: count }, (_, at) => of(String(at + 1)));
}

// value: the plugins of a full computer, by manager: enough of each that one question per plugin shows.
const parts = {
    apt: numbered(24, (at) => [
        `@big/apt-${at}`,
        plugin(`    install:\n        apt: [deb-${at}, deb-${at}-data]\n`),
    ]),
    bun: numbered(5, (at) => [
        `@big/bun-${at}`,
        plugin(`    install:\n        bun: js-${at}\n`),
    ]),
    mise: numbered(14, (at) => [
        `@big/mise-${at}`,
        plugin(`    install:\n        mise: tool-${at}\n`),
    ]),
    script: numbered(10, (at) => [
        `@big/script-${at}`,
        plugin(
            `    install:\n        script:\n            - run: setup-${at}\n              installed-if: { path: ~/.setup-${at} }\n`,
        ),
    ]),
    seen: numbered(6, (at) => [
        `@big/seen-${at}`,
        plugin(
            `    installed-if: { command: seen-${at} }\n    install:\n        apt: [seen-${at}]\n`,
        ),
    ]),
};

const all = Object.values(parts).flat();

type Big = ReturnType<typeof bigWorld>;

// value: an Ubuntu that holds Bun and mise and none of the plugins, with what its commands are doing: how many it runs
// at once at most, and its round trips, the commands asked at once being one. A guest that takes a second to answer takes
// a second for each, however busy the computer of the proof is. `alone`, it answers no question about several names or
// several paths at once.
function bigWorld(alone = false) {
    const packs = new Map([
        [
            '@big/rest',
            `kind: pack\nsummary: 'The rest.'\nplugins: [${all
                .filter((_, at) => at % 2 === 1)
                .map(([name]) => `'${name}'`)
                .join(', ')}]\n`,
        ],
    ]);
    const dev = inWorld('linux', { beside: new Map(all), store: false }, packs);
    dev.held.add('bun').add('mise');
    const { run } = dev;
    const busy = { most: 0, now: 0, trips: 0 };
    let trip: Promise<void> | undefined;
    Object.defineProperty(dev, 'run', {
        value: async (...given: Parameters<typeof run>): Promise<Ran> => {
            busy.now += 1;
            busy.most = Math.max(busy.most, busy.now);
            trip ??= new Promise((back) => {
                setImmediate(() => {
                    trip = undefined;
                    busy.trips += 1;
                    back();
                });
            });
            await trip;
            try {
                const ran = await run(...given);
                return alone && grouped(wordsOf(given)) ? { exit: 127, output: '' } : ran;
            } finally {
                busy.now -= 1;
            }
        },
    });
    return { busy, dev };
}

function grouped(words: readonly string[]): boolean {
    return (
        (words[0] === 'apt-cache' && words.length > 9) ||
        (words[2] ?? '').startsWith('while ')
    );
}

// value: the two keys of a file that names half the plugins and packs the other half, planned as the Machinefile plans
// them: each step's words and command, and each notice; or the refusal.
async function plannedBy({ dev }: Pick<Big, 'dev'>): Promise<unknown> {
    const plugins = JSON.stringify(all.filter((_, at) => at % 2 === 0).map(([name]) => name));
    const documents = new Map([
        ['plugins', plugins],
        ['packs', '["@big/rest"]'],
    ]);
    try {
        return await asOne(background(), async (context) => {
            const plans: (Prepared | undefined)[] = [];
            for (const [name, document] of documents) {
                const key = (dev.part.keys ?? []).find((one) => one.name === name);
                plans.push(
                    await key?.prepare?.(withDocuments(context, documents), dev, document, []),
                );
            }
            return plans.map((plan) => [
                plan?.steps.map((step) => [step.does(), step.run(), step.root()]),
                plan?.notices,
            ]);
        });
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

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
        expect(planned).not.toBeTypeOf('string');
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
            dpkg: 1,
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
