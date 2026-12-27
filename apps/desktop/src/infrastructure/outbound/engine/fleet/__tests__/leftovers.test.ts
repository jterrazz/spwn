import { describe, expect, test } from 'vitest';

import { engineFleet } from '../fleet.ts';
import { clock, heard, holding, last, line, valueOf } from './bench.ts';

describe('leftovers', () => {
    test('a silent disk verification expires and a late answer cannot authorize deletion', async () => {
        // Given - a local guest with a review and an engine that holds the verification
        const engine = holding();
        const timer = clock();
        const fleet = engineFleet({ timer, transport: engine.transport });
        heard(fleet.devices);
        const machine = { id: 'check', name: 'Check', state: 'stopped', ephemeral: true };
        engine.of('machines.list')[0]?.tell(line({ answer: { machines: [machine] } }));
        const disk = { origin: 'ubuntu', creation: 'check@2', disk: 64 };
        const answer = line({ answer: { ...machine, leftover: disk } });
        engine.of('machines.show')[0]?.tell(answer);
        const call = { name: 'machines.delete', inputs: { name: 'check' }, reviewedDisk: disk };
        const ran = fleet.run(call, { kind: 'typed', name: 'check' });

        // When - the deadline passes
        const pending = engine.of('machines.show')[1];
        timer.pass(32_000);

        // Then - a late answer has no effect
        expect(pending?.hung()).toBe(true);
        pending?.tell(answer);
        await expect(ran).resolves.toMatchObject({ kind: 'refused' });
        expect(engine.of('machines.delete')).toHaveLength(0);
    });

    test('only an identified disk can be offered and a replacement stops the delete', async () => {
        // Given - the same id but a different creation after review
        const engine = holding();
        const fleet = engineFleet({ timer: clock(), transport: engine.transport });
        heard(fleet.devices);
        const disks = heard(fleet.leftovers);
        const machine = { id: 'test', name: 'Test', state: 'stopped', ephemeral: true };
        engine.of('machines.list')[0]?.tell(line({ answer: { machines: [machine] } }));
        const disk = { origin: 'ubuntu', creation: 'test@2', disk: 64 };
        engine.of('machines.show')[0]?.tell(line({ answer: { ...machine, leftover: disk } }));
        expect(valueOf(last(disks))).toStrictEqual([
            { device: 'this-mac', machine: 'test', size: 64, review: disk },
        ]);
        const call = { name: 'machines.delete', inputs: { name: 'test' }, reviewedDisk: disk };
        const ran = fleet.run(call, { kind: 'typed', name: 'test' });
        engine
            .of('machines.show')[1]
            ?.tell(line({ answer: { ...machine, leftover: { ...disk, creation: 'test@3' } } }));

        // Then - a stale decision cannot erase another guest
        await expect(ran).resolves.toMatchObject({ kind: 'refused' });
        expect(engine.of('machines.delete')).toHaveLength(0);
    });
});
