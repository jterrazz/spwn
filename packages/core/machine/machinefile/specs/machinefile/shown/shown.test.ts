import { settled } from '@spwn/test/double';

import { hold } from '../../../../../kernel/secret/value.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import { groundOf } from '../../../__tests__/machinefile/outcomes.ts';
import { named } from '../../../__tests__/machinefile/proofs.ts';
import { shown } from '../../../internal/application/planning.ts';

// invariant: every call that declares `shows` runs no step and answers `machinefile.unseen` when asked with no
// digest, with a yes and without: what it would run is shown, never run.
async function unseenCalls(): Promise<void> {
    // Given - a guest with commands that require review of a digest
    const ground = await groundOf();
    const dev = named(ground.machines, 'dev');

    const calls = (ground.part.calls ?? [])
        .map((bound) => bound(dev).meta())
        .filter((meta) => meta.confirms && 'seen' in meta.declared)
        .map((meta) => meta.name)
        .toSorted();
    const told: (readonly [string, number, string])[] = [];

    // When - request each change with and without a bare yes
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

    // Then - apply and update both refuse without a review and no command reaches the guest
    expect(calls).toStrictEqual(['machinefile.apply', 'machinefile.update']);
    expect(told).toStrictEqual(
        calls.flatMap((call) => [
            [call, 2, 'machinefile.unseen'],
            [call, 2, 'machinefile.unseen'],
        ]),
    );
    expect(dev.ran).toStrictEqual([]);
}

describe('shown', () => {
    afterEach(settled);

    test(
        'every call that shows what it would run runs no step and answers unseen when asked with no digest',
        unseenCalls,
    );

    test('the command of a step handed an input says that there is one, and nothing of it', () => {
        // Given - a step handed an input
        const input = hold('', new TextEncoder().encode('orchid'));
        const step = writes('fetch it', ['fetch', '-'], '/x').given(input);

        // Then - the plan says the input is given privately
        expect(shown([{ key: 'plugins', removes: false, step }])[0]?.run).toBe(
            'fetch - (its input given privately)',
        );
    });

    test('the command of a step says an address it is handed without what the address hides', () => {
        // Given - a step handed an address with a query
        const secret = ['orchid', 'lantern', 'velvet'].join('-');
        const step = writes('fetch it', ['fetch', `https://get.example/app.pkg?k=${secret}`], '/x');

        // Then - the plan shows its place alone, and the step still runs it whole
        expect(shown([{ key: 'plugins', removes: false, step }])[0]?.run).toBe(
            'fetch https://get.example/app.pkg?withheld',
        );
        expect(step.run()[1]?.endsWith(secret)).toBe(true);
    });
});
