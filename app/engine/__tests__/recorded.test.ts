import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { bind } from '@spwn/core/kernel/call/call';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import { refused } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';

import { asked, cleared, grounded, kept } from './__setup__/ground.ts';

const came = process.cwd();

afterEach(() => {
    process.chdir(came);
    cleared();
});

type Asking = {
    readonly call: string;
    readonly told: unknown;
};

const recording = join(import.meta.dir, '../../desktop/specs/pages/engine.json');

// value: the calls of the recording the trial replayed: the life of a machine, and the removal of an automation.
const ported = new Set(['automations.remove', 'machines.delete', 'machines.start', 'machines.stop']);

const machineReleased = new Mode({
    code: 'machine.released',
    repair: 'do it from the released Spwn, which runs the machines of this Mac',
    type: refused,
    when: 'this machine is still run by the released Spwn',
});

const extensionReleased = new Mode({
    code: 'extension.released',
    repair: 'do it from the released Spwn; --plan still says what it would do',
    type: refused,
    when: 'the machine is still run by the released Spwn, so nothing acts on it before the swap',
});

const machine = { machine: { help: 'the machine', how: 'argument' } } as const;
const named = { name: { help: 'the machine', how: 'argument' } } as const;

// invariant: each call is declared as the Go declares it, by what crosses the wire: its name, its inputs, the word it
// asks and the failures it may answer; what it answers is the released Spwn's refusal, as the recording's host held
// both machines. The confirmations are the kernel's own, never a stand-in's.
const calls = [
    bind(
        {
            errors: [machineReleased],
            example: 'machines start dev',
            far: true,
            inputs: machine,
            mark: 'acts',
            name: 'machines.start',
            summary: 'Start a machine that is stopped.',
        },
        async (_context, input) => await Promise.reject(machineReleased.of(input.machine)),
    ),
    bind(
        {
            confirm: (input) => ({ consequence: `what runs on the machine ${input.machine} and was not saved` }),
            errors: [machineReleased],
            example: 'machines stop dev --yes',
            inputs: machine,
            mark: 'confirm',
            name: 'machines.stop',
            summary: 'Stop a machine that runs, its disk kept.',
        },
        async (_context, input) => await Promise.reject(machineReleased.of(input.machine)),
    ),
    bind(
        {
            confirm: (input) => ({ consequence: `the machine ${input.name}, its disk and everything on it` }),
            errors: [machineReleased],
            example: 'machines delete dev --confirm dev',
            far: true,
            inputs: named,
            mark: 'confirm',
            name: 'machines.delete',
            names: 'name',
            summary: 'Delete a machine and its disk, for good.',
        },
        async (_context, input) => await Promise.reject(machineReleased.of(input.name)),
    ),
    bind(
        {
            confirm: (input) => ({
                consequence: `the job ${input.label}, which stops and no longer starts by itself`,
            }),
            errors: [extensionReleased],
            example: 'automations remove this-mac com.example.sync --confirm com.example.sync',
            inputs: {
                machine: { help: 'the machine', how: 'on' },
                label: { help: 'the job', how: 'argument' },
            },
            mark: 'confirm',
            name: 'automations.remove',
            names: 'label',
            summary: "Remove a job of the machine's user: stop it, then delete its file.",
        },
        async () => await Promise.reject(extensionReleased.of('automations.remove')),
    ),
];

describe('recorded', () => {
    test('the lines the desktop recorded cross the engine socket as the Go engine answered them, byte for byte', async () => {
        // Given - the recording the desktop replays, its lines of the calls the trial held, asked one connection each
        const askings = (JSON.parse(readFileSync(recording, 'utf8')) as readonly Asking[]).filter((one) =>
            ported.has(one.call),
        );
        const g = grounded();
        process.chdir(g.p.state);
        const p = g.p.with({ calls, peer: g.local.peer });
        const bound = p.bound(g.folder);
        if ('refused' in bound) {
            throw bound.refused;
        }
        const [context, cancel] = withCancel(background());
        const served = p.serve(context, bound.listener, kept());
        const read: string[] = [];
        for (const one of askings) {
            const { told: _told, ...line } = one;
            read.push(await asked(p.socket(), JSON.stringify(line)));
        }
        cancel();
        await served;
        p.unbound(g.folder, bound.listener, bound.made);
        g.folder.close();

        // Then - the seven lines, each answered as the recording holds it, to the byte
        expect(askings.length).toBe(7);
        expect(read).toStrictEqual(askings.map((one) => `${JSON.stringify(one.told)}\n`));
    });
});
