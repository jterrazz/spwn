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
                call('storage.free', { device: 'domekitchen-linux' }),
                call('accounts.sign-out', { account: 'gh', on: 'domekitchen-linux' }),
                call('storage.move', { on: 'domekitchen-linux', plugin: 'npm' }),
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
        // Given - a plan that names domekitchen-linux by its id, and a file whose name holds it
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

    test('a link asks again for the host of the very plan its mark is of', async () => {
        // Given - a host read as the sheet opened, and a plan that goes to another one since
        const fleet = planning(
            async () =>
                await Promise.resolve({ host: 'new.example', mark: MARK, steps: ['Connect'] }),
        );
        const about = { ...call('devices.link', { name: 'mini' }), windowHost: 'old.example' };

        // When - the link is reviewed
        const act = await reviewed(about, engine, fleet);

        // Then - the question names the host of the plan, whose mark goes with its yes
        expect(act?.body).toContain('over SSH to new.example and');
        expect([act?.exact, act?.call.shown?.mark]).toStrictEqual([['Connect'], MARK]);
    });

    test('an unlink folds the steps of its plan, and says no line that costs nothing', async () => {
        // Given - a device no machine runs on
        const empty = {
            ...engine,
            devices: engine.devices.map((one) => ({ ...one, machines: [] })),
        };
        const fleet = planning(
            async () => await Promise.resolve({ mark: MARK, steps: ['Forget the way'] }),
        );

        // When - its unlink is reviewed
        const about = call('devices.forget', { device: engine.devices[0]?.id ?? '' });
        const act = await reviewed(about, empty, fleet);

        // Then - its sentence, its name to type, and the steps one press away
        expect([act?.consequences, act?.exact]).toStrictEqual([[], ['Forget the way']]);
        expect(act?.typed).toBe(engine.devices[0]?.id);
        expect(act?.call.shown?.mark).toBe(MARK);
    });

    test('an act the engine refuses to plan is never asked', async () => {
        // Given - an engine whose Machinefile decides
        const fleet = planning(async () => {
            await Promise.resolve();
            throw new Error('Its Machinefile decides.');
        });

        // When - the extension is turned off
        const act = reviewed(
            call('extensions.off', { extension: 'storage', on: 'domekitchen-linux' }),
            engine,
            fleet,
        );

        // Then - its reason comes instead of a question
        await expect(act).rejects.toThrow('Its Machinefile decides.');
    });
});
