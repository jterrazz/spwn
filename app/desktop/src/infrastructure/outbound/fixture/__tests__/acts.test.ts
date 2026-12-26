import { describe, expect, test } from 'vitest';

import type { Ask } from '../../../../application/fleet/acts.ts';
import { actOf } from '../../../../application/fleet/acts.ts';
import { isUnserved, UNSERVED } from '../../../../application/fleet/read.ts';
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
            { inputs: { names: ['domekitchen-linux'] }, name: 'machines.stop' },
            { kind: 'yes' },
        );
        const [running] = operations.value();
        time.pass(1500);
        const [second] = operations.value();

        // Then - the demo's steps and label, and the step that moved
        expect(running?.label).toBe('Stopping domekitchen-linux…');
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
            { inputs: { names: ['domekitchen-linux'] }, name: 'machines.stop' },
            { kind: 'yes' },
        );
        time.pass(2400);

        // Then - the end said in its words, and the machine stopped
        await expect(ran).resolves.toStrictEqual({
            kind: 'done',
            said: 'Stopped domekitchen-linux in 2.4\u202Fs',
        });
        expect(operations.value()[0]?.said).toBe('Stopped domekitchen-linux in 2.4\u202Fs');
        expect(
            machinesOf(value(fleet.devices)).find(({ id }) => id === 'domekitchen-linux')?.power,
        ).toBe('stopped');
    });

    test('signing in clears the need it answers', async () => {
        // Given - the fixture with its GitHub need
        const time = clock();
        const fleet = fixtureFleet({ timer: time });

        // When - the sign-in runs to its end
        const ran = fleet.run(
            { inputs: { account: 'github', on: 'domekitchen-linux' }, name: 'accounts.sign-in' },
            { kind: 'yes' },
        );
        time.pass(2500);
        await ran;

        // Then - the need is gone
        expect(value(fleet.needs).map(({ id }) => id)).not.toContain('github');
    });

    test('an extension turned off at a machine stands off there alone, until it follows its default again', async () => {
        // Given - the fixture, and how Activity stands on two machines
        const time = clock();
        const fleet = fixtureFleet({ timer: time });
        const stands = () =>
            ['domekitchen-linux', 'web-server'].map((place) => {
                const standing =
                    fleet.standing === undefined ? UNSERVED : value(fleet.standing('usage', place));
                return isUnserved(standing) ? undefined : standing.state;
            });
        const before = stands();

        // When - it is turned off at the first, then left to its default
        const turned = async (name: 'extensions.off' | 'extensions.unset') => {
            const ran = fleet.run(
                { inputs: { extension: 'usage', on: 'domekitchen-linux' }, name },
                { kind: 'yes' },
            );
            time.pass(60_000);
            await ran;
            return stands();
        };

        // Then - only that machine changed, and it is back
        expect(before).toStrictEqual(['on', 'on']);
        await expect(turned('extensions.off')).resolves.toStrictEqual(['off', 'on']);
        await expect(turned('extensions.unset')).resolves.toStrictEqual(['on', 'on']);
    });

    test('a call the demo has no act for is refused as not built', async () => {
        // Given - the fixture
        const fleet = fixtureFleet({ timer: clock() });

        // When - an act no table names is run
        const ran = await fleet.run(
            { inputs: { name: 'domekitchen-linux' }, name: 'machines.clone' },
            { kind: 'yes' },
        );

        // Then - it is refused, not built
        expect(ran).toStrictEqual({ kind: 'refused', said: 'Not available yet.' });
    });

    test.each([
        ['Mac mini', { kind: 'done', said: 'mac-mini is a server' }],
        ['mac mini', { kind: 'refused', said: 'The name typed is not Mac mini' }],
    ])('%s typed for a server is held against the name shown', async (name, expected) => {
        // Given - the fixture
        const fleet = fixtureFleet({ timer: clock() });

        // When - this Mac is made a server under that name
        const ran = await fleet.run(
            { inputs: { machine: 'mac-mini' }, name: 'servers.enable' },
            { kind: 'typed', name },
        );

        // Then - only the name as it is shown gives the word
        expect(ran).toStrictEqual(expected);
    });

    test('a renamed machine keeps its id, and a name another holds is refused', async () => {
        // Given - the fixture
        const fleet = fixtureFleet({ timer: clock() });
        const rename = async (name: string) =>
            await fleet.run(
                { inputs: { machine: 'tmp-bench9', name }, name: 'machines.edit' },
                { kind: 'yes' },
            );

        // When - it is given a new name, then one another machine holds
        const ran = [await rename('Lab'), await rename('Domekitchen-Linux')];

        // Then - the name alone changed, once
        expect(ran.map(({ said }) => said)).toStrictEqual([
            'Renamed to Lab',
            'Domekitchen-Linux is taken. Choose a different name.',
        ]);
        expect(machinesOf(value(fleet.devices)).find(({ id }) => id === 'tmp-bench9')?.name).toBe(
            'Lab',
        );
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
            { inputs: { name: 'tmp-bench9' }, name: 'machines.delete' },
            view,
            fleet.built,
        );
        const answer = await typing(act);
        const ran = fleet.run(act.call, answer ?? { kind: 'yes' });
        time.pass(2000);

        // Then - the name was typed, the bench is deleted, and the live line says it
        expect(answer).toStrictEqual({ kind: 'typed', name: 'tmp-bench9' });
        await expect(ran).resolves.toStrictEqual({
            kind: 'done',
            said: 'Deleted tmp-bench9 in 2\u202Fs',
        });
        expect(machinesOf(value(fleet.devices)).map(({ id }) => id)).not.toContain('tmp-bench9');
    });

    test("the demo's sizes and usual lengths reach a confirmation from the fixture alone", () => {
        // Given - the fixture and its fleet as last read, with its images, its leftovers and its usual lengths
        const fleet = fixtureFleet({ timer: clock() });
        const view = {
            devices: value(fleet.devices),
            images: value(fleet.images),
            leftovers: value(fleet.leftovers),
            library: value(fleet.library),
            now: FIXED_NOW,
            operations: [],
            usual: fleet.usual,
        };

        // When - the free the demo's need asks is said
        const act = actOf(
            {
                inputs: { device: 'mac-mini', image: 'macos-sequoia-base', leftovers: 'yes' },
                name: 'storage.free',
            },
            view,
            fleet.built,
        );

        // Then - the demo's words, its sizes and its usual length
        expect([act.title, act.verb, act.usual]).toStrictEqual([
            'Free 41\u202FGB on Mac mini?',
            'Free 41\u202FGB',
            3000,
        ]);
        expect(act.consequences.map(({ text }) => text)).toStrictEqual([
            'macos-sequoia-base, a system image · 38\u202FGB',
            'The disk left by tmp-bench8 · 3\u202FGB',
        ]);
    });
});
