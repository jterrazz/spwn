import { describe, expect, test } from 'vitest';

import { fixtureFleet } from '../../../infrastructure/outbound/fixture/fleet.ts';
import type { Fleet } from '../gateway.ts';
import { reviewed } from '../reviewed.ts';
import { call, engine } from './engine.ts';

const base = fixtureFleet({ timer: { after: () => () => undefined }, variant: 'unserved' });
const MARK = '0123456789abcdef';
const planning = (plan: NonNullable<Fleet['plan']>): Fleet => ({ ...base, plan });

describe('reviewed', () => {
    test('a free shows its plan, and an act its own button undoes keeps it folded', async () => {
        // Given - an engine that says what each act would do
        const fleet = planning(
            async () => await Promise.resolve({ mark: MARK, steps: ['Empty the caches'] }),
        );

        // When - a free, a sign-out and a move are reviewed
        const acts = await Promise.all(
            [
                call('storage.free', { device: 'development-linux' }),
                call('accounts.sign-out', { account: 'gh', on: 'development-linux' }),
                call('storage.move', { on: 'development-linux', plugin: 'npm' }),
            ].map(async (one) => await reviewed(one, engine, fleet)),
        );

        // Then - the plan stands before the button of what frees or moves, and one press away otherwise
        expect(
            acts.map((act) => [act?.consequences.map(({ text }) => text), act?.exact, act?.typed]),
        ).toStrictEqual([
            [['Empty the caches'], undefined, undefined],
            [[], ['Empty the caches'], undefined],
            [['Empty the caches'], undefined, 'npm'],
        ]);
        expect(acts.map((act) => act?.call.shown?.mark)).toStrictEqual([MARK, MARK, MARK]);
    });

    test('a step names its machine as its person calls it, and leaves every longer name alone', async () => {
        // Given - a plan that names development-linux by its id, and a file whose name holds it
        const [device] = engine.devices;
        const id = device?.id ?? '';
        const fleet = planning(
            async () =>
                await Promise.resolve({
                    mark: MARK,
                    steps: [`Empty ${id}: 2 GB, and keep ${id}-old`],
                }),
        );
        const named = {
            ...engine,
            devices: engine.devices.map((one) => (one.id === id ? { ...one, name: 'Desk' } : one)),
        };

        // When - the free is reviewed
        const act = await reviewed(call('storage.free', { device: id }), named, fleet);

        // Then - its name, once
        expect(act?.consequences.map(({ text }) => text)).toStrictEqual([
            `Empty Desk: 2 GB, and keep ${id}-old`,
        ]);
    });

    test('an act the engine refuses to plan is never asked', async () => {
        // Given - an engine whose Machinefile decides
        const fleet = planning(async () => {
            await Promise.resolve();
            throw new Error('Its Machinefile decides.');
        });

        // When - the extension is turned off
        const act = reviewed(
            call('extensions.off', { extension: 'storage', on: 'development-linux' }),
            engine,
            fleet,
        );

        // Then - its reason comes instead of a question
        await expect(act).rejects.toThrow('Its Machinefile decides.');
    });
});
