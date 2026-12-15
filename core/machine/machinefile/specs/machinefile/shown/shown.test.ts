import { settled } from '@spwn/test/double';

import {
    apply,
    diffOf,
    explain,
    follow,
    list,
    planOf,
    unfollow,
    update,
    validate,
} from '../../../contract/machinefile.ts';
import { groundOf } from '../__setup__/outcomes.ts';
import { named } from '../__setup__/proofs.ts';

// value: the calls of the brick whose confirm, read for an ask of a file with no digest, says it only shows what it
// would run.
function showing(): readonly string[] {
    const unseen = { machinefile: 'Machinefile', phase: null, remove: 'false', seen: null };
    const calls: readonly unknown[] = [
        apply,
        diffOf,
        explain,
        follow,
        list,
        planOf,
        unfollow,
        update,
        validate,
    ];
    return calls.flatMap((one) => {
        if (typeof one !== 'object' || one === null) {
            return [];
        }
        const confirm: unknown = Reflect.get(one, 'confirm');
        const action: unknown =
            typeof confirm === 'function' ? Reflect.apply(confirm, one, [unseen]) : undefined;
        const shows: unknown =
            typeof action === 'object' && action !== null ? Reflect.get(action, 'shows') : false;
        return shows === true ? [String(Reflect.get(one, 'name'))] : [];
    });
}

describe('shown', () => {
    afterEach(settled);

    // invariant: every call that declares `shows` runs no step and answers `machinefile.unseen` when asked with no
    // digest, with a yes and without: what it would run is shown, never run.
    test('every call that shows what it would run runs no step and answers unseen when asked with no digest', async () => {
        // Given - the machines of the outcome tables, and the calls whose declaration shows
        const ground = await groundOf();
        const calls = showing();
        const dev = named(ground.machines, 'dev');

        // When - each is asked of the Machinefile of dev with no digest, without a yes then with one
        const told: (readonly [string, number, string])[] = [];
        for (const call of calls) {
            const verb = call.slice('machinefile.'.length);
            for (const yes of [[], ['--yes']]) {
                const [exit, , refused] = await dev.command(
                    'machinefile',
                    verb,
                    '--on',
                    'dev',
                    'Machinefile',
                    ...yes,
                );
                told.push([call, exit, refused.split(':')[0] ?? '']);
            }
        }

        // Then - apply and update show, each answered unseen, and no step ran on dev
        expect(calls).toStrictEqual(['machinefile.apply', 'machinefile.update']);
        expect(told).toStrictEqual(
            calls.flatMap((call) => [
                [call, 2, 'machinefile.unseen'],
                [call, 2, 'machinefile.unseen'],
            ]),
        );
        expect(dev.ran).toStrictEqual([]);
    });
});
