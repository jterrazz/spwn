import { holds } from '../held.ts';
import { labelOf } from '../holder.ts';
import { Operations, targetOf } from '../operations.ts';
import { asker, engine, found, lasting, made, reading, states } from './__setup__/lasting.ts';
import { names } from './__setup__/specimens.ts';

const on = (machine: string): string => JSON.stringify({ machine });

describe('signing', () => {
    // invariant: a sign-in waits for a person for as long as its code lasts, and what its owner asks of the machine
    // meanwhile waits for neither.
    test.each(['machines.stop', 'machines.restart', 'machines.delete'])(
        '%s of a machine runs at once while its sign-in waits for a person',
        async (call) => {
            // Given - a sign-in that waits on dev
            const registry = new Operations({ now: () => 7 });
            const signing = lasting('accounts.sign-in', false, made);
            const act = lasting(call, false, made);
            const calls = engine([signing.handler, act.handler], registry, {});
            const waiting = found(calls, 'accounts.sign-in').invoke(asker([], reading), on('dev'));
            await signing.started;

            // When - the act is asked of dev
            const acting = found(calls, call).invoke(
                asker([], reading),
                call === 'machines.delete' ? JSON.stringify({ name: 'dev' }) : on('dev'),
            );
            await act.started;
            const during = states(registry);
            act.release();
            const answered = await acting;
            signing.release();
            await waiting;

            // Then - it ran and ended before the sign-in
            expect(answered).toStrictEqual(made);
            expect(during).toContain('accounts.sign-in running');
        },
    );

    test('two sign-ins on one machine run in turn, and one on another machine beside them', async () => {
        // Given - sign-ins that wait for a person
        const registry = new Operations({ now: () => 7 });
        const signing = lasting('accounts.sign-in', false, made);
        const calls = engine([signing.handler], registry, {});

        // When - two are asked on dev, and one on web
        const all = ['dev', 'dev', 'web'].map(
            async (machine) =>
                await found(calls, 'accounts.sign-in').invoke(asker([], reading), on(machine)),
        );
        await signing.started;
        await Bun.sleep(5);
        const during = registry.list().map(({ state, target }) => `${target.name} ${state}`);
        signing.release();

        // Then - the second on dev waited for the first alone, and all ended
        expect(during.toSorted()).toStrictEqual(['dev queued', 'dev running', 'web running']);
        await expect(Promise.all(all)).resolves.toStrictEqual([made, made, made]);
    });

    test('a sign-in is of its machine, whatever it holds', () => {
        // Given - the keys the lock table names for it on dev
        const keys = holds(names)('accounts.sign-in', { machine: 'dev', service: 'gh' });

        // Then - its operation and its label name dev, and none of its keys is the machine's own
        expect([
            targetOf('accounts.sign-in', keys),
            labelOf('accounts.sign-in', keys),
        ]).toStrictEqual([{ kind: 'machine', name: 'dev' }, 'accounts.sign-in of dev']);
        expect(keys.map((key) => key.name)).not.toContain('guest:dev');
    });
});
