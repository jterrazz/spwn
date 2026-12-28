import { defineCall } from '../../../../../extension/bind.ts';
import { machineSpace } from '../../../../../extension/extension.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { noMachine } from '../../../../host/host.ts';
import { opened } from '../../../__tests__/engine/opened.ts';
import { over } from '../../../composition.ts';

// value: a probe that answers the process its handle says the engine runs as on the machine it is asked of.
const engined = {
    answers: wire.document('', { engine: wire.integer(), guest: wire.bool() }),
    errors: [],
    example: 'watcher engine dev',
    inputs: {},
    mark: 'reads',
    name: 'watcher.engine',
    summary: 'Say the process of the engine on a machine.',
} as const;

function watcher(): Extension {
    return {
        calls: [
            defineCall({
                declaration: engined,
                run: async (_context, machine) =>
                    await Promise.resolve({ engine: machine.engine(), guest: machine.guest() }),
                command: { on: 'machine', refuses: [] },
            }),
        ],
        name: 'watcher',
        space: machineSpace,
        summary: 'A part of the proofs that says the process of the engine.',
    };
}

describe('process', () => {
    test('testThePartIsHandedTheEngineOnTheMacItRunsOn', async () => {
        // Given - the engine run as the process 4242, over This Mac and dev
        const core = over(
            { started: { pid: 4242, since: '', socket: '' } },
            {
                fleet: () => ({
                    locate: async (_context, name) => {
                        if (![thisMac, 'dev'].includes(name)) {
                            throw noMachine.of(name);
                        }
                        return await Promise.resolve(name);
                    },
                }),
            },
            watcher(),
        );
        const { run } = await opened(core);

        // When - the probe is asked on each machine
        const told = [
            await run('watcher', 'engine', '--on', thisMac),
            await run('watcher', 'engine', '--on', 'dev'),
        ];

        // Then - This Mac is handed the engine's process and is no guest; dev is handed 0 as a guest
        expect(told).toStrictEqual([
            [0, '{"engine":4242,"guest":false}', ''],
            [0, '{"engine":0,"guest":true}', ''],
        ]);
    });
});
