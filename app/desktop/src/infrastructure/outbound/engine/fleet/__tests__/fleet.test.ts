import { describe, expect, test } from 'vitest';

import { isUnserved } from '../../../../../application/fleet/read.ts';
import { engineFleet } from '../fleet.ts';
import { clock, heard, holding, last, line, readNow, valueOf } from './bench.ts';

describe('fleet', () => {
    test('the reads no engine call serves answer unserved at once, and ask nothing', () => {
        // Given - an engine
        const engine = holding();
        const fleet = engineFleet({ timer: clock(), transport: engine.transport });

        // When - health, rules, journal and usage are read
        const reads: unknown[] = [
            readNow(fleet.health),
            readNow(fleet.rules),
            readNow(fleet.journal),
            readNow(fleet.usage('dev', 'cpu', '1h')),
        ];

        // Then - each unserved, nothing asked for them
        expect(reads.map((read) => isUnserved(read))).toStrictEqual([true, true, true, true]);
        expect(engine.asked).toStrictEqual([]);
    });

    test("each operation the engine tells, its step the one running, its steps' usual length unserved", () => {
        // Given - an engine
        const engine = holding();
        const reads = heard(
            engineFleet({ timer: clock(), transport: engine.transport }).operations,
        );
        const operation = {
            by: 'desktop',
            call: 'machines.create',
            cancellable: true,
            id: 'op1',
            label: 'Spawning dev-2…',
            started: 1000,
            state: 'running',
            steps: [
                { name: 'The system image', state: 'done' },
                { name: 'Boot', state: 'running' },
            ],
            target: { kind: 'machine', name: 'dev-2' },
        };

        // When - the list answers it
        engine.of('operations.list')[0]?.tell(line({ answer: { operations: [operation] } }));

        // Then - one spawn on step 1
        const [one] = valueOf(last(reads));
        expect([
            one?.id,
            one?.label,
            one?.target,
            one?.step,
            one?.spawn,
            one?.cancellable,
        ]).toStrictEqual(['op1', 'Spawning dev-2…', 'dev-2', 1, true, true]);
        expect(one?.steps.every((step) => isUnserved(step.usual))).toBe(true);
        expect(isUnserved(one?.stepStarted)).toBe(true);
    });

    test('an act is asked once with its word, and what it became is said', async () => {
        // Given - an engine
        const engine = holding();
        const fleet = engineFleet({ timer: clock(), transport: engine.transport });

        // When - a stop is run with the yes, then a delete with the name typed, and the engine answers both
        const stopped = fleet.run(
            { inputs: { names: ['development-linux'] }, name: 'machines.stop' },
            { kind: 'yes' },
        );
        engine
            .of('machines.stop')[0]
            ?.tell(line({ answer: { id: 'm1', name: 'development-linux', state: 'stopped' } }));
        const deleted = fleet.run(
            { inputs: { name: 'dev' }, name: 'machines.delete' },
            { kind: 'typed', name: 'dev' },
        );
        engine
            .of('machines.delete')[0]
            ?.tell(
                line({ failure: { code: 'machine.no-machine', when: 'no machine is named dev' } }),
            );

        // Then - the word carried, the outcome said
        expect(engine.of('machines.stop').map(({ input, word }) => [input, word])).toStrictEqual([
            [{ name: 'development-linux' }, { confirmed: true, target: 'development-linux' }],
        ]);
        expect(engine.of('machines.delete').map(({ word }) => word)).toStrictEqual([
            { target: 'dev', typed: 'dev' },
        ]);
        await expect(stopped).resolves.toStrictEqual({
            kind: 'done',
            said: 'Stopped development-linux',
        });
        await expect(deleted).resolves.toStrictEqual({
            kind: 'refused',
            said: 'no machine is named dev',
        });
    });

    test('a call no engine has is never asked, and is refused as not built', async () => {
        // Given - an engine
        const engine = holding();
        const fleet = engineFleet({ timer: clock(), transport: engine.transport });

        // When - a rebuild is run
        const ran = await fleet.run(
            { inputs: { name: 'dev' }, name: 'machines.rebuild' },
            { kind: 'typed', name: 'dev' },
        );

        // Then - nothing asked
        expect(ran).toStrictEqual({ kind: 'refused', said: 'not built yet' });
        expect(engine.asked).toStrictEqual([]);
        expect(fleet.built('machines.rebuild')).toBe(false);
    });
});
