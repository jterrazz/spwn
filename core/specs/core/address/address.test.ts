import { example } from '@spwn/extensions/example';
import { settled } from '@spwn/test/double';

import { defineCall } from '../../../extension/bind.ts';
import { onMachine } from '../../../extension/command.ts';
import type { Extension } from '../../../extension/extension.ts';
import { wire } from '../../../extension/vocabulary.ts';
import { fleet, released } from '../__setup__/machines.ts';
import { devAndLab } from '../__setup__/steps.ts';

// value: the specimen with one call alone, which answers where This Mac's hypervisor runs the machine it is asked on.
function locating(): Extension {
    return {
        ...example(),
        calls: [
            defineCall({
                command: { on: onMachine, refuses: [] },
                declaration: {
                    answers: wire.document('', { address: wire.text() }),
                    errors: [],
                    example: 'example located dev',
                    inputs: {},
                    mark: 'reads',
                    name: 'example.located',
                    summary: 'Say where This Mac runs a machine.',
                },
                run: async (context, machine) => ({
                    address: await machine.address(context, machine.name()),
                }),
            }),
        ],
        pages: [],
    };
}

describe('address', () => {
    afterEach(settled);

    afterAll(released);

    test("the address of a machine is the one This Mac's hypervisor leases it, asked of the hypervisor and never of the guest", async () => {
        // Given - the core over dev and lab, the hypervisor leasing dev an address
        const on = await fleet(devAndLab, {
            extensions: [locating()],
            guests: { address: '192.168.64.7' },
        });
        const before = on.asked.length;

        // When - the specimen asks where dev runs
        const [exit, out] = await on.run('example', 'located', '--on', 'dev');

        // Then - the hypervisor's address, asked by `tart ip`, and nothing run inside dev
        const asked = on.asked.slice(before);
        expect([
            exit,
            out.includes('192.168.64.7'),
            asked.some((args) => args[0] === 'ip' && args.includes('dev')),
            asked.filter((args) => args[0] === 'exec'),
        ]).toStrictEqual([0, true, true, []]);
    });
});
