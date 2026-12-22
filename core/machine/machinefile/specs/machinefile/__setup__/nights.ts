import type { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { moving } from '../../../../../extension/filed.ts';
import { defineKey } from '../../../../../extension/key.ts';
import type { Key } from '../../../../../extension/key.ts';
import {
    background,
    recordedOutput,
    recordedTarget,
} from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import { composed } from '../../../composition.ts';
import type { Composed } from '../../../composition.ts';
import { leftOf } from './listed.ts';
import { fails, listOfWords, machineOf, projectOf } from './proofs.ts';
import type { Project } from './proofs.ts';

// value: a Library of the proofs: each file by its name, its text, the commit it is read at and where its source comes
// from, all the proof's to move.
export type Shelf = Record<string, { commit: string; from?: string; text: string }>;

export const commit = 'a'.repeat(40);

function shelved(shelf: Shelf): NonNullable<Composed['library']> {
    return async (_context, name) => {
        const held = shelf[name];
        const raw = new TextEncoder().encode(`kind: machinefile\n${held?.text ?? ''}`);
        return await Promise.resolve([
            raw,
            held !== undefined,
            held?.commit ?? '',
            held?.from ?? '',
        ] as const);
    };
}

// value: a machine of the proofs that sleeps: its nights by their time, what its last night left, what its check says,
// and the lines the journal was handed, each as its call, its machine, the code it ended on and what it says.
export type Sleeping = {
    readonly ask: (...words: readonly string[]) => Promise<string>;
    readonly dev: Machine;
    readonly journal: string[];
    readonly left: () => Promise<unknown>;
    readonly needs: () => Promise<unknown>;
    readonly night: (
        when: string,
        context?: Context,
    ) => Promise<readonly [readonly string[], string]>;
    readonly part: Extension;
    readonly project: Project;
};

export async function sleeping(given: {
    readonly files?: Readonly<Record<string, string>>;
    readonly keep?: () => Promise<void>;
    readonly keys: readonly Key[];
    readonly shelf?: Shelf;
}): Promise<Sleeping> {
    const project = await projectOf(given.files);
    const journal: string[] = [];
    const part = composed({
        journal: {
            keep: async (context, name, ended) => {
                await given.keep?.();
                const code = ended === undefined ? 'done' : from(ended).mode.code;
                const line = `${name} ${recordedTarget(context) ?? '?'} ${code}`;
                const output = recordedOutput(context);
                journal.push(output === '' ? line : `${line}: ${output}`);
            },
        },
        keys: given.keys,
        library: shelved(given.shelf ?? {}),
        project: project.files,
        root: undefined,
    });
    const dev = machineOf('dev', part);
    const ask = async (...words: readonly string[]): Promise<string> => {
        const [verb = '', ...rest] = words;
        const [exit, out, error] = await dev.command('machinefile', verb, '--on', 'dev', ...rest);
        if (exit !== 0) {
            throw new Error(error);
        }
        return out;
    };
    return {
        ask,
        dev,
        journal,
        left: async () => leftOf(await ask('list')),
        needs: async () =>
            await part.checks?.find((one) => one.name === 'nightly')?.read(background(), dev),
        night: async (when, context = background()) => {
            const job = part.jobs?.find((one) => one.name === 'nightly');
            const before = dev.ran.length;
            let thrown = '';
            try {
                await job?.run(context, dev, new Date(when));
            } catch (error) {
                thrown = fails(error);
            }
            return [dev.ran.slice(before), thrown];
        },
        part,
        project,
    };
}

// value: the moments of a night a proof can act at: while the update is planned, while it runs, and while the plan of
// the apply is read.
export type Moment = 'plan' | 'update planned' | 'update run';

// value: a key of the proofs that says its words once each, and whose updater moves one installed tool; `at` is told
// each moment as the night reaches it.
export function hooked(at: (moment: Moment) => Promise<void>): Key {
    const said = new Set<string>();
    const key = defineKey({
        items: (wanted: readonly string[]) => wanted,
        name: 'words',
        prepare: async (_context, machine, wanted) => {
            await at('plan');
            const left = (wanted ?? []).filter((word) => !said.has(word));
            return {
                carry: async (context) => {
                    for (const word of left) {
                        await machine.run(context, 'say', word);
                        said.add(word);
                    }
                    return [left.map((word) => ({ does: `say ${word}`, output: '' })), undefined];
                },
                removes: [],
                steps: left.map((word) => writes(`say ${word}`, ['say', word])),
            };
        },
        wanted: listOfWords,
    });
    return moving(key, async (_context, machine) => {
        await at('update planned');
        return {
            carry: async (context) => {
                await machine.run(context, 'say', 'done');
                await at('update run');
                return [[{ does: 'move the tool', output: '' }], undefined];
            },
            removes: [],
            steps: [writes('move the tool', ['say', 'done'])],
        };
    });
}

export const quiet = async (): Promise<void> => {
    await Promise.resolve();
};
