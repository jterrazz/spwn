import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';

import { Operations } from '../operations.ts';
import type { Operation } from '../registry.ts';
import { asker, found, lasting, reading } from './__setup__/lasting.ts';
import { settled } from './__setup__/specimens.ts';
import { clashing, engine, fetching, making, open, sorted, targets } from './__setup__/staged.ts';

// value: the makes a registry holds, beside the delete that holds the turn in these proofs.
function makes(registry: Operations): readonly Operation[] {
    return registry.list().filter((one) => one.call === 'machines.create');
}

// invariant: LA-L4 read finding 5: a make waiting for the turn is an operation at once, queued, cancellable and listed,
// so the tray can cancel it and a quit counts it; its target names no machine until its claim took one, and its asker
// is told nothing before that claim (LA-L4 finding 1).
describe('running', () => {
    test('a make waiting for the turn is listed queued and cancellable at once, before its claim, and its asker told nothing', async () => {
        // Given - a delete that holds the turn until let go
        const registry = new Operations({ now: () => 0 });
        const ran: string[] = [];
        const lines: unknown[] = [];
        const first = lasting('machines.delete', false, 'deleted');
        const calls = engine(
            [fetching(open, []), making({ claim: open, make: open }, ran), first.handler],
            registry,
        );
        const deleting = found(calls, 'machines.delete').invoke(background(), '{"name":"b"}');
        await first.started;

        // When - dev is made while the delete holds the turn, then its operation is cancelled
        const made = settled(
            found(calls, 'machines.create').invoke(
                asker(lines, reading),
                '{"name":"dev","image":"macos"}',
            ),
        );
        await Bun.sleep(50);
        const waiting = makes(registry).map((one) => ({
            cancellable: one.cancellable,
            label: one.label,
            state: one.state,
            target: one.target,
        }));
        registry.cancel(makes(registry)[0]?.id ?? '');
        const cancelled = from(await made).mode.code;
        first.release();
        await deleting;

        // Then - the make was listed queued with no machine named, ended cancelled unclaimed, its asker told no line
        const ended = sorted(registry).filter((one) => one.startsWith('machines.create'));
        expect([waiting, cancelled, ran, lines, ended]).toStrictEqual([
            [
                {
                    cancellable: true,
                    label: 'Making a new machine',
                    state: 'queued',
                    target: { kind: 'machine', name: '' },
                },
            ],
            'engine.cancelled-queued',
            [],
            [],
            ['machines.create cancelled'],
        ]);
    });

    test('a make that waited for the turn is acked under its claimed id, the one operation it was listed as', async () => {
        // Given - a delete that holds the turn until let go, and a make of dev asked behind it
        const registry = new Operations({ now: () => 0 });
        const lines: unknown[] = [];
        const first = lasting('machines.delete', false, 'deleted');
        const calls = engine(
            [fetching(open, []), making({ claim: open, make: open }, []), first.handler],
            registry,
        );
        const deleting = found(calls, 'machines.delete').invoke(background(), '{"name":"b"}');
        await first.started;
        const made = found(calls, 'machines.create').invoke(
            asker(lines, reading),
            '{"name":"dev","image":"macos"}',
        );
        await Bun.sleep(50);
        const queued = makes(registry).map((one) => one.id);

        // When - the delete lets go of the turn
        first.release();
        await deleting;

        // Then - the one operation, by the same id, was acked and ended under dev, every line naming dev
        expect([
            await made,
            makes(registry).map((one) => [one.id, one.label, one.target.name, one.state]),
            targets(lines).every((one) => one === 'dev') && lines.length > 0,
        ]).toStrictEqual(['dev', [[queued[0], 'Making dev', 'dev', 'done']], true]);
    });

    test('a make waiting for the turn whose name is then taken is told its watchers failed and leaves no operation', async () => {
        // Given - a delete that holds the turn, and a watcher of every change of a make
        const registry = new Operations({ now: () => 0 });
        const seen: string[] = [];
        registry.watched((one) => {
            if (one.call === 'machines.create') {
                seen.push(`${one.state} ${one.target.name}`);
            }
        });
        const lines: unknown[] = [];
        const first = lasting('machines.delete', false, 'deleted');
        const calls = engine([fetching(open, []), clashing(open), first.handler], registry);
        const deleting = found(calls, 'machines.delete').invoke(background(), '{"name":"b"}');
        await first.started;

        // When - Dev, a name taken, is made behind the delete, which then lets go
        const refused = settled(
            found(calls, 'machines.create').invoke(
                asker(lines, reading),
                '{"name":"Dev","image":"linux"}',
            ),
        );
        await Bun.sleep(50);
        const during = makes(registry).length;
        first.release();
        await deleting;

        // Then - listed while it waited, once more as it named the act it waits for, refused with no line, told failed, and gone from the registry
        expect([
            during,
            String(await refused).endsWith('machine.taken: Dev'),
            lines,
            seen,
            makes(registry),
        ]).toStrictEqual([1, true, [], ['queued ', 'queued ', 'failed '], []]);
    });

    // invariant: LA-L4B read finding 2: a make the engine's end stops while it waits for the turn was the owner's make:
    // invariant: it reads interrupted and stays listed, so the window says it stopped when Spwn restarted.
    test('a make waiting for the turn when the engine ends reads interrupted, and stays listed', async () => {
        // Given - an engine whose context ends, and a delete that holds the turn until let go
        const registry = new Operations({ now: () => 0 });
        const [ending, end] = withCancel(background());
        const first = lasting('machines.delete', false, 'deleted');
        const calls = engine(
            [fetching(open, []), making({ claim: open, make: open }, []), first.handler],
            registry,
            ending,
        );
        const deleting = settled(
            found(calls, 'machines.delete').invoke(background(), '{"name":"b"}'),
        );
        await first.started;
        const made = settled(
            found(calls, 'machines.create').invoke(
                asker([], reading),
                '{"name":"dev","image":"macos"}',
            ),
        );
        await Bun.sleep(50);

        // When - the engine ends while the make waits
        end();
        await made;
        first.release();
        await deleting;

        // Then - the make is still listed, interrupted, its machine never named
        expect(makes(registry).map((one) => [one.state, one.target.name, one.ended])).toStrictEqual(
            [['interrupted', '', 0]],
        );
    });
});
