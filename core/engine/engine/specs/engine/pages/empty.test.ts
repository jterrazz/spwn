import { defineCall } from '../../../../../extension/bind.ts';
import { onMachine } from '../../../../../extension/command.ts';
import { machineSpace, runOnMachine } from '../../../../../extension/extension.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { listing, plugIcon } from '../../../../../extension/page.ts';
import { marshal } from '../../../../../kernel/call/json.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { refused } from '../../../../../kernel/failure/failure.ts';
import { Mode } from '../../../../../kernel/failure/mode.ts';
import { document } from '../../../../../kernel/page/document.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { noMachine } from '../../../../host/host.ts';
import { over } from '../../../composition.ts';

const followsItsMac = new Mode({
    code: 'lamp.follows-its-mac',
    repair: 'keep its Mac awake instead',
    type: refused,
    when: 'the machine sleeps and wakes with its Mac',
});

const broken = new Mode({
    code: 'lamp.broken',
    repair: 'mend it',
    type: refused,
    when: 'the lamp is broken',
});

const shine = {
    answers: wire.document('', {}),
    errors: [followsItsMac, broken],
    example: 'lamp show dev',
    inputs: {},
    mark: 'reads',
    name: 'lamp.show',
    summary: 'Show the lamp of a machine.',
} as const;

// value: a part whose call refuses on `dev` by a state of the machine its page names, and on `lab` by a fault.
function lamp(): Extension {
    return {
        calls: [
            defineCall({
                command: { on: onMachine, refuses: [] },
                declaration: shine,
                run: async (_context, machine) => {
                    await Promise.resolve();
                    throw (machine.name() === 'dev' ? followsItsMac : broken).of(machine.name());
                },
            }),
        ],
        grants: [runOnMachine],
        name: 'lamp',
        pages: [
            {
                answers: shine.name,
                blocks: () => document({ says: 'the lamp' }),
                emptyWhen: [followsItsMac],
                icon: plugIcon,
                id: 'lamp',
                order: 1,
                pattern: listing,
                title: 'Lamp',
            },
        ],
        space: machineSpace,
        summary: 'A part of the proofs whose page rests on a state of the machine.',
    };
}

async function read(page: string): Promise<string> {
    const core = over(
        { started: { pid: 0, since: '', socket: '' } },
        {
            fleet: () => ({
                locate: async (_context, name) => {
                    if (!['dev', 'lab'].includes(name)) {
                        throw noMachine.of(name);
                    }
                    await Promise.resolve();
                },
                names: async () => await Promise.resolve(['dev', 'lab']),
                run: async () => await Promise.resolve({ exit: 0, output: '' }),
            }),
        },
        lamp(),
    );
    const handler = core.calls.find((one) => one.meta().name === 'pages.read');
    return marshal(await handler?.invoke(background(), JSON.stringify({ page })));
}

describe('empty', () => {
    test('a refusal a page names as a state of the machine reads the page empty, in its sentence, never unread', async () => {
        // Given - a page that names the machine following its Mac as a state, and a fault it does not name

        // When - it is read where it rests, and where it breaks
        const rests = await read('machine/dev/lamp');
        const breaks = await read('machine/lab/lamp');

        // Then - the first is read empty with the refusal's sentence and repair; the fault stays unread
        expect(rests).toBe(
            '{"document":{"blocks":[],"none":"The machine sleeps and wakes with its Mac. To change it: keep its Mac awake instead.","says":"Lamp of dev"},"kept":false,"state":"read"}',
        );
        expect(breaks).toBe(
            '{"marked":"lamp.broken","why":"the lamp is broken","state":"unread"}',
        );
    });
});
