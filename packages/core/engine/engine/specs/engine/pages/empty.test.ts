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
import { noMachine, unreachable } from '../../../../host/host.ts';
import { awake } from '../../../__tests__/engine/opened.ts';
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

// value: what the call refuses on each machine: `dev` a state of the machine, `lab` a fault, `far` the core's own
// refusal of a machine it could not reach.
const refusals: Readonly<Record<string, Mode>> = {
    dev: followsItsMac,
    far: unreachable,
    lab: broken,
};

// value: a part whose call refuses on every machine, and whose page names the refusals it is handed as states.
function lamp(emptyWhen: readonly Mode[]): Extension {
    return {
        calls: [
            defineCall({
                command: { on: onMachine, refuses: [] },
                declaration: shine,
                run: async (_context, machine) => {
                    await Promise.resolve();
                    throw (refusals[machine.name()] ?? broken).of(machine.name());
                },
            }),
        ],
        grants: [runOnMachine],
        name: 'lamp',
        pages: [
            {
                answers: shine.name,
                blocks: () => document({ says: 'the lamp' }),
                emptyWhen,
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

async function read(page: string, emptyWhen: readonly Mode[] = [followsItsMac]): Promise<string> {
    const core = over(
        { started: { pid: 0, since: '', socket: '' } },
        {
            fleet: () => ({
                locate: async (_context, name) => {
                    if (!Object.keys(refusals).includes(name)) {
                        throw noMachine.of(name);
                    }
                    return await Promise.resolve(name);
                },
                names: async () => await Promise.resolve(Object.keys(refusals)),
                run: async () => await Promise.resolve({ exit: 0, output: '' }),
            }),
        },
        lamp(emptyWhen),
    );
    await awake(core);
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
        expect(breaks).toBe('{"marked":"lamp.broken","why":"the lamp is broken","state":"unread"}');
    });

    test('a page empty says the refusal that came, never words of its own under the same code', async () => {
        // Given - a page that names the state by its code with words of its own
        const own = new Mode({
            code: followsItsMac.code,
            repair: 'nothing to do',
            type: refused,
            when: 'all is well',
        });

        // When - it is read where it rests
        const rests = await read('machine/dev/lamp', [own]);

        // Then - the page says the refusal's sentence and repair
        expect(rests).toBe(
            '{"document":{"blocks":[],"none":"The machine sleeps and wakes with its Mac. To change it: keep its Mac awake instead.","says":"Lamp of dev"},"kept":false,"state":"read"}',
        );
    });

    test('a core refusal a page names is never read as its empty state', async () => {
        // Given - a page that names the core's refusal of a machine it could not reach, which its call does not declare

        // When - it is read on a machine that could not be reached
        const far = await read('machine/far/lamp', [followsItsMac, unreachable]);

        // Then - the page stays unread, the fault said
        expect(far).toContain('"state":"unread"');
        expect(far).toContain(unreachable.code);
    });
});
