import { runOnMachine } from '../../../../../extension/extension.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { defineKey, Key } from '../../../../../extension/key.ts';
import { writes } from '../../../../../extension/vocabulary.ts';
import type { Step } from '../../../../../extension/vocabulary.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import type { Effect } from '../../../../../plugin/plugin.ts';
import { noMachine } from '../../../../host/host.ts';
import { over } from '../../../composition.ts';
import type { Given } from '../../../composition.ts';

// value: a step of each kind, by its name: one that claims root, two that reach root by themselves, by a path or by a
// name, and one that runs as the user.
function stepsOfEachKind(): Readonly<Record<string, Step>> {
    return {
        ask: writes('ask for the rights', ['osascript', '-e', 'beep']),
        claim: writes('install git as root', ['apt-get', 'install', 'git']).asRoot(),
        plain: writes('say hello', ['echo', 'hello']),
        sudo: writes('reboot', ['/usr/bin/sudo', 'reboot']),
    };
}

// value: a part of the proofs whose key plans the step its document names: one that claims root, one that reaches
// root by itself, or one that runs as the user.
export function climber(): Extension {
    const steps = stepsOfEachKind();
    return {
        grants: [runOnMachine],
        keys: [
            defineKey({
                name: 'climb',
                wanted: wire.text(),
                plan: async (_context, _machine, wanted) => {
                    const step = steps[wanted];
                    return await Promise.resolve(step === undefined ? [] : [step]);
                },
            }),
        ],
        name: 'climber',
        summary: 'A part of the proofs that plans a step of each kind.',
    };
}

// value: a part of the proofs whose key takes back, and moves, by the step its item or its document names.
function dropper(): Extension {
    const steps = stepsOfEachKind();
    const of = (name: string): readonly Step[] => {
        const step = steps[name];
        return step === undefined ? [] : [step];
    };
    return {
        grants: [runOnMachine],
        keys: [
            new Key({
                items: () => ['sudo', 'claim', 'plain'],
                name: 'drop',
                plan: async () => await Promise.resolve([]),
                remove: async (_context, _machine, items) =>
                    await Promise.resolve(items.map((item) => ({ item, steps: of(item) }))),
                update: async (_context, _machine, wanted) =>
                    await Promise.resolve(of(wanted.replaceAll('"', ''))),
            }),
        ],
        name: 'dropper',
        summary: 'A part of the proofs that takes back and moves a step of each kind.',
    };
}

// value: what the engine hands the parts of its machinery, composed over the climber and the dropper, one machine `dev`
// Spwn made, and the effects handed.
export function handed(...effects: readonly Effect[]): Given {
    let given: Given | undefined;
    over(
        { effects, started: { pid: 0, since: '', socket: '' } },
        {
            fleet: () => ({
                locate: async (_context, name) => {
                    if (name !== 'dev') {
                        throw noMachine.of(name);
                    }
                    return await Promise.resolve(name);
                },
                made: async (_context, name) => await Promise.resolve(name === 'dev'),
                names: async () => await Promise.resolve(['dev']),
            }),
            parts: (from) => {
                given = from;
                return [];
            },
        },
        climber(),
        dropper(),
    );
    if (given === undefined) {
        throw new Error('the engine handed its machinery nothing');
    }
    return given;
}
