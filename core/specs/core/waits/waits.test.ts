import { settled } from '@spwn/test/double';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { defineExtension, machineSpace, runOnMachine } from '../../../extension/extension.ts';
import type { Extension } from '../../../extension/extension.ts';
import { defineKey } from '../../../extension/key.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { writes } from '../../../kernel/step/step.ts';
import type { Step } from '../../../kernel/step/step.ts';
import { fleet, released } from '../__setup__/machines.ts';

// value: a part of the proofs whose key `alarm` waits on `chores`, though its name comes first.
async function plan(
    _context: unknown,
    _machine: unknown,
    program: string,
): Promise<readonly Step[]> {
    return await Promise.resolve([writes(`run ${program}`, [program])]);
}

function orderly(): Extension {
    return defineExtension({
        grants: [runOnMachine],
        keys: [
            defineKey({ after: ['chores'], name: 'alarm', plan, wanted: wire.text() }),
            defineKey({ name: 'chores', plan, wanted: wire.text() }),
        ],
        name: 'orderly',
        space: machineSpace,
        summary: 'A part of the proofs whose one key waits on its other.',
    });
}

afterEach(settled);

describe('waits', () => {
    afterEach(released);

    test('testAKeyOfAnExtensionThatWaitsOnAFailedKeyIsNotRun: what a key waits on crosses the engine to the Machinefile: the plan puts the key waited on first, and a key whose wait failed is never run', async () => {
        // Given - the core over dev with the part, and a Machinefile whose key named first waits on the other
        const on = await fleet([{ name: 'dev', running: true }], { extensions: [orderly()] });
        writeFileSync(join(on.project, 'Machinefile'), 'alarm: ring\nchores: shout\n');

        // When - it is planned, then applied
        const [, planned, refusedPlan] = await on.run(
            'machinefile',
            'plan',
            '--on',
            'dev',
            'Machinefile',
        );
        const digest = /"digest":"(?<digest>[^"]+)"/u.exec(planned)?.groups?.digest ?? '';
        const [exit, , refused] = await on.run(
            'machinefile',
            'apply',
            '--on',
            'dev',
            '--seen',
            digest,
            '--yes',
            'Machinefile',
        );

        // Then - shout is planned before ring, the apply fails, and ring never reached the machine
        const shout = planned.indexOf('run shout');
        const ring = planned.indexOf('run ring');
        expect([
            refusedPlan,
            shout !== -1 && ring > shout,
            exit === 0,
            refused,
            on.asked.filter((args) => args.includes('ring')),
        ]).toStrictEqual([
            '',
            true,
            false,
            'machinefile.step-failed: dev: chores: run shout (exit 1): Failed to connect to the VM using its control socket: The operation couldn’t be completed. (GRPC.GRPCConnectionPoolError error 1.), is the Tart Guest Agent running?; alarm: 1 step(s) not run, waiting on chores',
            [],
        ]);
    });
});
