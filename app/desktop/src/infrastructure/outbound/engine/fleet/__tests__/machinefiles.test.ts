import { describe, expect, test } from 'vitest';

import { servedOf } from '../../../../../application/fleet/read.ts';
import { changed, FLEET, heard, last, line, timeOf, valueOf } from './bench.ts';
import { app, installs, listing, SETTING } from './drift.ts';
import { told } from './told.ts';

const [DEV, ASLEEP] = ['m1', 'm2'];
const LISTED = line({ answer: listing([app('bun', 'absent')]) });
const planned = (...steps: readonly object[]) =>
    line({ answer: { digest: 'aaaaaaaaaaaaaaaa', steps } });
const powered = (state: string) => ({
    answer: { machines: FLEET.machines.map((one) => ({ ...one, state })) },
});

const aloneOf = (...steps: readonly object[]) => {
    const { engine, fleet } = told();
    const reads = heard(fleet.machinefile(DEV));
    engine.of('machinefile.list')[0]?.tell(LISTED);
    engine.of('machinefile.plan')[0]?.tell(planned(...steps));
    return valueOf(last(reads)).plan?.alone;
};

describe('machinefiles', () => {
    test('a machine is read once for all who draw it, and no machine is read before one is opened', () => {
        // Given - the fleet known, and nothing opened
        const { engine, fleet } = told();
        const before = engine.of('machinefile.list').length;

        // When - a page and its tab both ask the same machine
        heard(fleet.machinefile(DEV));
        heard(fleet.machinefile(DEV));

        // Then - the engine is asked for that one, once
        expect(before).toBe(0);
        expect(engine.of('machinefile.list').map((one) => one.input)).toStrictEqual([
            { machine: DEV },
        ]);
    });

    test('a machine at rest is asked nothing, and is read once it runs', async () => {
        // Given - a machine that is not running
        const { engine, fleet } = told();
        const reads = heard(fleet.machinefile(ASLEEP));
        expect(last(reads)).toMatchObject({ kind: 'unread', said: /not running/u });
        expect(engine.of('machinefile.list')).toHaveLength(0);

        // When - it runs
        await changed(engine, 'machines.list', powered('running'));

        // Then - it is read
        expect(engine.of('machinefile.list')).toHaveLength(1);
    });

    test('a machine that goes to rest keeps its last answer, with its age and no plan to apply', async () => {
        // Given - a machine read with a plan
        const { engine, fleet, timer } = told();
        const reads = heard(fleet.machinefile(DEV));
        engine.of('machinefile.list')[0]?.tell(LISTED);
        engine.of('machinefile.plan')[0]?.tell(planned(installs('bun')));
        const before = last(reads);

        // When - it stops, a minute later
        timer.pass(60_000);
        await changed(engine, 'machines.list', powered('stopped'));

        // Then - the same answer stays, dated when it was read
        const after = last(reads);
        expect(after).toMatchObject({
            at: before?.kind === 'read' ? before.at : 0,
            kept: true,
            kind: 'read',
        });
        expect(valueOf(after).checks).toStrictEqual(valueOf(before).checks);
        expect([valueOf(before).plan === undefined, valueOf(after).plan]).toStrictEqual([
            false,
            undefined,
        ]);
    });

    test.each([
        ['whole', 'done', 5000, undefined],
        ['whole', 'failed', 5000, false],
        ['bun', 'done', 5000, false],
        ['whole', 'done', -5000, false],
    ])(
        'an answer read before a %s installation %s, %i ms from it, is trusted only when nothing ended since',
        async (part, state, after, matches) => {
            // Given - a machine read as not matched, then an installation told on it
            const { engine, fleet, timer } = told();
            const reads = heard(fleet.machinefile(DEV));
            engine.of('operations.list')[0]?.tell(line({ answer: { operations: [] } }));
            const answer = { files: [{ file: 'base', matches: false, source: '@spwn' }] };
            engine.of('machinefile.list')[0]?.tell(line({ answer: { ...answer, machine: DEV } }));
            const isMatched = () => {
                const { matches: read } = valueOf(last(reads));
                return servedOf(read);
            };
            const before = isMatched();
            const applied = {
                call: 'machinefile.apply',
                cancellable: false,
                ended: timeOf(timer) + after,
                id: 'applied',
                label: 'Installing',
                part,
                started: 1,
                state,
                steps: [],
                target: { kind: 'machine', name: DEV },
            };
            engine.of('operations.watch')[0]?.tell(line({ each: applied }));

            // When - it stops
            await changed(engine, 'machines.list', powered('stopped'));

            // Then - its last answer says it does not match only when no installation ended well since
            expect([before, isMatched()]).toStrictEqual([false, matches]);
        },
    );

    test('while a machine is read again its last answer stays and says so', async () => {
        // Given - a machine read, that stopped
        const { engine, fleet } = told();
        const reads = heard(fleet.machinefile(DEV));
        engine.of('machinefile.list')[0]?.tell(LISTED);
        await changed(engine, 'machines.list', powered('stopped'));

        // When - it runs again and has not answered yet
        await changed(engine, 'machines.list', powered('running'));

        // Then - its last answer is drawn, being read again
        expect(engine.of('machinefile.list')).toHaveLength(2);
        expect(last(reads)).toMatchObject({
            kept: true,
            kind: 'read',
            refresh: { acting: 'Reading it again.', kind: 'waiting' },
        });
    });

    test('a step key belongs to one app only when every step of it is about that app', () => {
        // Given - a plan about one app, then about two, then with a step nobody can name
        const unnamed = { does: 'refresh the packages', key: 'plugins' };

        // Then - one app is tied to its key, two apps or a step about nobody known tie none
        expect(aloneOf(installs('bun'), SETTING)).toStrictEqual({
            key: 'plugins',
            plugin: '@spwn/bun',
        });
        expect(aloneOf(installs('bun'), installs('jq'))).toBeUndefined();
        expect(aloneOf(installs('bun'), unnamed)).toBeUndefined();
    });
});
