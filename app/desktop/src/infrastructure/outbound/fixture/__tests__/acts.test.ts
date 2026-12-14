import { describe, expect, test } from 'vitest';

import type { Ask } from '../../../../application/fleet/acts.ts';
import { actOf } from '../../../../application/fleet/acts.ts';
import { fixtureFleet } from '../fleet.ts';
import { FIXED_NOW } from '../state.ts';
import { clock, latest, machinesOf, value } from './bench.ts';

// value: a port that answers every act with the name it asks typed.
const typing: Ask = async (act) => await Promise.resolve({ kind: 'typed', name: act.typed ?? '' });

describe('acts', () => {
    test('a stop runs its two steps on the clock, as the demo labels them', () => {
        // Given - the fixture on a clock that moves by hand, its operations followed
        const time = clock();
        const fleet = fixtureFleet({ timer: time });
        const operations = latest(fleet.operations);

        // When - a stop is run, confirmed, and its first step passes
        void fleet.run(
            { inputs: { names: ['development-linux'] }, name: 'machines.stop' },
            { kind: 'yes' },
        );
        const [running] = operations.value();
        time.pass(1500);
        const [second] = operations.value();

        // Then - the demo's steps and label, and the step that moved
        expect(running?.label).toBe('Stopping development-linux…');
        expect(running?.steps.map(({ name, usual }) => [name, usual])).toStrictEqual([
            ['Asking it to shut down', 1500],
            ['Turning it off', 900],
        ]);
        expect([running?.step, second?.step]).toStrictEqual([0, 1]);
    });

    test('a stop ends with the machine stopped, and the live line says it', async () => {
        // Given - the fixture on a clock that moves by hand, its operations followed
        const time = clock();
        const fleet = fixtureFleet({ timer: time });
        const operations = latest(fleet.operations);

        // When - a stop is run, confirmed, to its end
        const ran = fleet.run(
            { inputs: { names: ['development-linux'] }, name: 'machines.stop' },
            { kind: 'yes' },
        );
        time.pass(2400);

        // Then - the end said in its words, and the machine stopped
        await expect(ran).resolves.toStrictEqual({
            kind: 'done',
            said: 'Stopped development-linux in 2.4\u202Fs',
        });
        expect(operations.value()[0]?.said).toBe('Stopped development-linux in 2.4\u202Fs');
        expect(
            machinesOf(value(fleet.devices)).find(({ id }) => id === 'development-linux')?.power,
        ).toBe('stopped');
    });

    test('signing in clears the need it answers', async () => {
        // Given - the fixture with its GitHub need
        const time = clock();
        const fleet = fixtureFleet({ timer: time });

        // When - the sign-in runs to its end
        const ran = fleet.run(
            { inputs: { account: 'github', on: 'development-linux' }, name: 'accounts.sign-in' },
            { kind: 'yes' },
        );
        time.pass(2500);
        await ran;

        // Then - the need is gone
        expect(value(fleet.needs).map(({ id }) => id)).not.toContain('github');
    });

    test('a call the demo has no act for is refused as not built', async () => {
        // Given - the fixture
        const fleet = fixtureFleet({ timer: clock() });

        // When - an act no table names is run
        const ran = await fleet.run(
            { inputs: { name: 'development-linux' }, name: 'machines.clone' },
            { kind: 'yes' },
        );

        // Then - it is refused, not built
        expect(ran).toStrictEqual({ kind: 'refused', said: 'not built yet' });
    });

    test('an act said by actOf and answered through the port runs with the name typed', async () => {
        // Given - the fixture and its fleet as last read
        const time = clock();
        const fleet = fixtureFleet({ timer: time });
        const view = {
            devices: value(fleet.devices),
            library: value(fleet.library),
            now: FIXED_NOW,
            operations: [],
        };

        // When - the delete of a bench is said, asked, then run to its end
        const act = actOf(
            { inputs: { name: 'tmp-bench4' }, name: 'machines.delete' },
            view,
            fleet.built,
        );
        const answer = await typing(act);
        const ran = fleet.run(act.call, answer ?? { kind: 'yes' });
        time.pass(2000);

        // Then - the name was typed, the bench is deleted, and the live line says it
        expect(answer).toStrictEqual({ kind: 'typed', name: 'tmp-bench4' });
        await expect(ran).resolves.toStrictEqual({
            kind: 'done',
            said: 'Deleted tmp-bench4 in 2\u202Fs',
        });
        expect(machinesOf(value(fleet.devices)).map(({ id }) => id)).not.toContain('tmp-bench4');
    });
});
