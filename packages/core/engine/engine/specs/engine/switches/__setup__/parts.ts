import { adapted, on as placedOn } from '../../../../../../extension/adapter.ts';
import { defineCall } from '../../../../../../extension/bind.ts';
import { machineSpace } from '../../../../../../extension/extension.ts';
import type { Extension } from '../../../../../../extension/extension.ts';
import { wire } from '../../../../../../kernel/schema/schema.ts';
import { notGranted } from '../../../../../host/host.ts';

// value: whether a probe is on for the machine it is asked of, as its handle says.
const turned = wire.document('', { on: wire.bool() });

// value: the file that decided in place of the switch an extension turned for itself, empty when none did.
const owned = wire.document('', { file: wire.text() });

const asked = {
    answers: turned,
    errors: [],
    example: 'probe turned dev',
    inputs: {},
    mark: 'reads',
    name: 'probe.turned',
    summary: 'Say whether the probe is on for a machine.',
} as const;

// value: a probe that answers, for the machine it is asked of, whether it is on there, as its handle says.
export function probe(): Extension {
    return {
        calls: [
            defineCall({
                declaration: asked,
                run: async (context, machine) => ({ on: await machine.turnedOn(context) }),
                command: { on: 'machine', refuses: [] },
            }),
        ],
        name: 'probe',
        space: machineSpace,
        summary: 'A part of the proofs that says whether it is on.',
    };
}

const chosenTurned = {
    ...asked,
    example: 'chosen turned --on dev',
    name: 'chosen.turned',
    summary: 'Say whether the chosen probe is on for a machine.',
} as const;

const chosenEnable = {
    answers: owned,
    confirm: () => ({ consequence: 'the machine, which the probe now reaches' }),
    errors: [],
    example: 'chosen enable --on dev',
    inputs: {},
    mark: 'plans',
    name: 'chosen.enable',
    summary: 'Turn the chosen probe on for a machine.',
} as const;

// value: a probe off on every machine until its owner turns it on there, which turns its own switch once the name of
// the machine is typed again, and answers the file that decides in its place; its plan reads that file's name alone.
export function chosen(): Extension {
    return {
        calls: [
            defineCall({
                declaration: chosenTurned,
                run: async (context, machine) => ({
                    on: await machine.turnedOn(context),
                }),
                command: { on: 'machine', refuses: [] },
            }),
            defineCall({
                declaration: chosenEnable,
                plan: async (context, machine) => ({
                    steps: [`decided by ${await machine.fileNaming(context)}`],
                    writes: [],
                }),
                run: async (context, machine) => ({
                    file: await machine.turn(context, true),
                }),
                command: {
                    names: true,
                    on: 'machine',
                    question: {
                        detail: 'The probe reaches the machine.',
                        loses: 'Nothing.',
                        title: 'Turn the probe on?',
                    },
                    refuses: [],
                },
            }),
        ],
        name: 'chosen',
        opt: true,
        space: machineSpace,
        summary: 'A part of the proofs that is off until it is turned on.',
    };
}

const reached = {
    ...asked,
    answers: wire.document('', { output: wire.text() }),
    errors: [notGranted],
    example: 'reach run dev',
    name: 'reach.run',
    summary: 'Run a command on a machine, granted nothing.',
} as const;

// value: a part granted nothing, off until it is turned on, that runs a command on the machine it is asked of.
export function reach(): Extension {
    return {
        calls: [
            defineCall({
                declaration: reached,
                run: async (context, machine) => {
                    const ran = await machine.run(context, 'uname');
                    return { output: ran.output };
                },
                command: { on: 'machine', refuses: [] },
            }),
        ],
        name: 'reach',
        opt: true,
        space: machineSpace,
        summary: 'A part of the proofs granted nothing.',
    };
}

// value: a part of This Mac alone, whose one job does nothing.
export function local(): Extension {
    return {
        adapters: [adapted('power', [placedOn('macos.host')])],
        jobs: [
            {
                every: 60,
                name: 'tick',
                run: async () => {
                    await Promise.resolve();
                },
                why: 'a job of the proofs',
            },
        ],
        name: 'local',
        space: machineSpace,
        summary: 'A part of the proofs that runs on This Mac alone.',
    };
}
