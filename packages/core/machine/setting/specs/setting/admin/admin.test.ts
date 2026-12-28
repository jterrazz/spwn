import { settled } from '@spwn/test/double';

import { newMachine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import type { AsRoot, Prepared } from '../../../../../extension/key.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import type { Machine } from '../../../../../extension/machine.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../../kernel/step/step.ts';
import { atHome, awake, fails, wallpaper } from '../../../__tests__/setting/proofs.ts';
import { Store } from '../../../__tests__/setting/shelf.adapter.ts';
import { over } from '../../../composition.ts';
import { Settings } from '../../../internal/application/settings.ts';

// value: the rights of a plan of the proofs: each admin step handed is written down, and answers `exit`.
function rights(ran: string[], exit = 0): AsRoot {
    return async (_context, admin: Step) => {
        ran.push(`${admin.root() ? 'root' : 'user'}: ${admin.run().join(' ')}`);
        return await Promise.resolve({ exit, output: '' });
    };
}

// value: what a prepared plan's act did when carried with the rights of the proofs: the steps it says it ran, its
// failure said, and the admin steps the rights were handed.
async function carriedBy(
    prepared: Prepared,
    context: Context,
    exit = 0,
): Promise<readonly [readonly string[], string, readonly string[]]> {
    const ran: string[] = [];
    if (prepared.carry === undefined) {
        throw new Error('the key prepared no act');
    }
    const [did, failed] = await prepared.carry(context, rights(ran, exit));
    return [did.map((one) => one.does), failed === undefined ? '' : fails(failed), ran];
}

// value: the key `settings` of a brick, as a Machinefile prepares it on a machine.
function preparing(
    part: ReturnType<typeof over>,
): (machine: Machine, wanted: string, gone?: readonly string[]) => Promise<Prepared> {
    const [key] = part.keys ?? [];
    const prepare = key?.prepare;
    if (prepare === undefined) {
        throw new Error('the brick gives no key that carries out its own steps');
    }
    return async (machine, wanted, gone = []) => await prepare(background(), machine, wanted, gone);
}

function brick(): ReturnType<typeof over> {
    const store = new Store({ name: 'timezone', values: [] });
    return over(store, store, undefined, [awake, wallpaper]);
}

describe('admin', () => {
    afterEach(settled);

    // invariant: an admin effect's steps are shown beside its setting with their exact command, as admin steps, and run
    // only through the rights of the plan, on the day's word: never through the handle, never at night.
    test('an admin setting is planned with its admin step named, and runs through the rights of the plan by day alone', async () => {
        // Given - the brick with an admin effect, and This Mac
        const part = brick();
        const mac = newMachine(thisMac, part);
        const prepare = preparing(part);

        // When - the key plans it, carries it at night, then by day, then plans its taking back and carries that
        const prepared = await prepare(mac, '{"awake":"on"}');
        const night = await carriedBy(prepared, background());
        const day = await carriedBy(prepared, given(background()));
        const back = await prepare(mac, '{}', ['awake']);
        const taken = await carriedBy(back, given(background()));

        // Then - the admin step is shown as one; nothing at night; by day it ran through the rights, and so did its undo
        expect(prepared.steps.map((step) => [step.does(), step.root(), step.run()])).toStrictEqual([
            ['set awake to on', false, ['settings', 'set', 'awake', 'on']],
            ['keep the Mac awake', true, ['/usr/bin/pmset', '-a', 'sleep', '0']],
        ]);
        expect([night, day]).toStrictEqual([
            [
                [],
                "settings.not-applied: keep the Mac awake: an admin step runs only on the word given to the day's apply of the plan that names it, which the night never gives",
                [],
            ],
            [['set awake to on', 'keep the Mac awake'], '', ['root: /usr/bin/pmset -a sleep 0']],
        ]);
        expect(
            back.removes.map((one) => one.steps.map((step) => [step.does(), step.root()])),
        ).toStrictEqual([
            [
                ['take back awake', false],
                ['let the Mac sleep', true],
            ],
        ]);
        expect([taken, mac.ran]).toStrictEqual([
            [['take back awake', 'let the Mac sleep'], '', ['root: /usr/bin/pmset -a sleep 1']],
            [],
        ]);
    });

    // invariant: `settings set` and `settings unset` hold no rights, so an admin setting is refused there before any
    // step runs; an admin step that fails stops the value, which is not kept.
    test('the calls refuse an admin setting, and an admin step that fails keeps nothing', async () => {
        // Given - the brick, a machine of the fleet, and rights that answer exit 1
        const part = brick();
        const dev = newMachine('dev', part);
        const prepare = preparing(part);
        const store = new Store({ name: 'timezone', values: [] });
        const calls = new Settings(store, store, undefined, [awake]);
        await store.set('dev', 'awake', 'on');

        // When - the calls are asked for the admin setting, then the key carries it with rights that fail
        const said: string[] = [];
        for (const call of [
            async () => await calls.set(background(), dev, { name: 'awake', value: 'on' }),
            async () => await calls.unset(background(), dev, { name: 'awake' }),
        ]) {
            try {
                await call();
                said.push('');
            } catch (error) {
                said.push(fails(error));
            }
        }
        const prepared = await prepare(dev, '{"awake":"on"}');
        const [, failed, ran] = await carriedBy(prepared, given(background()), 1);
        const again = await prepare(dev, '{"awake":"on"}');

        // Then - both calls refused with nothing run; the failed step said; the value not kept, so planned again
        expect(said).toStrictEqual(['settings.admin-step: awake', 'settings.admin-step: awake']);
        expect([failed, ran, dev.ran]).toStrictEqual([
            'settings.not-applied: awake: keep the Mac awake (exit 1)',
            ['root: /usr/bin/pmset -a sleep 0'],
            [],
        ]);
        expect(again.steps).toHaveLength(2);
    });

    // invariant: only an effect that says it may change This Mac changes it; any other is refused there as before.
    test('an effect that may change This Mac is planned there, and one that may not is refused', async () => {
        // Given - the brick and This Mac
        const part = brick();
        const mac = newMachine(thisMac, part).answer('', 0, ...atHome('paint', 'blue'));
        const prepare = preparing(part);

        // When - each is planned on This Mac
        const awakePlan = await prepare(mac, '{"awake":"on"}');
        let refused = '';
        try {
            await prepare(mac, '{"wallpaper":"blue"}');
        } catch (error) {
            refused = fails(error);
        }

        // Then - the admin one is planned, the other refused as not here yet
        expect(awakePlan.steps).toHaveLength(2);
        expect(refused).toBe('settings.not-here-yet: wallpaper');
    });
});
