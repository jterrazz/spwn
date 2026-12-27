import { inGuest } from '@spwn/core/machine/machine';

import { newMachine } from '../../../../packages/core/engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Machine } from '../../../../packages/core/engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Machine as Handle, Ran } from '../../../../packages/core/extension/machine.ts';
import { compose } from '../../../../packages/core/machine/plugin/composition.ts';
import {
    escalates,
    Shelf,
} from '../../../../packages/core/machine/plugin/specs/plugin/__setup__/bench.ts';
import { readers } from '../../../../packages/core/machine/plugin/specs/plugin/__setup__/store.ts';
import { rootOf } from '../../../../packages/core/machine/plugin/specs/plugin/__setup__/sudo.adapter.ts';

// value: the Ubuntu the emulator models, by the digest `packages/test/specs/oracle/attest` pins.
const image =
    'ubuntu:24.04@sha256:562111b88caa79c71391c0c4d3c2114a7d5c35915c20561fd893cb1e07929e6b';

// value: what an image of Spwn has before any plugin: a person of its own, curl and unzip.
const prepared =
    'apt-get update -qq && apt-get install -y -qq --no-install-recommends ca-certificates curl unzip && useradd -m -s /bin/bash guest';

type Person = 'guest' | 'root';

type Said = { readonly exit: number; readonly errors: string; readonly output: string };

const homes = { guest: '/home/guest', root: '/root' } as const;

export type Box = {
    readonly dev: Machine;
    readonly close: () => void;
    // value: a line as root runs it, for what a machine has before any plugin.
    readonly rooted: (line: string) => Promise<Said>;
    // value: a line as a login shell of the guest's person reads it, bounded to a minute.
    readonly typed: (line: string) => Promise<Said>;
};

async function ran(command: readonly string[], input?: Uint8Array): Promise<Said> {
    const run = Bun.spawn([...command], {
        stderr: 'pipe',
        stdin: input ?? 'ignore',
        stdout: 'pipe',
    });
    const [output, errors, exit] = await Promise.all([
        new Response(run.stdout).text(),
        new Response(run.stderr).text(),
        run.exited,
    ]);
    return { errors, exit, output };
}

// value: the words that run a command in a container as a person, with an input held open for it.
function entered(name: string, person: Person, words: readonly string[]): readonly string[] {
    const home = homes[person];
    const as = ['-u', person, '-w', home, '-e', `HOME=${home}`];
    return ['docker', 'exec', '-i', ...as, '-e', 'DEBIAN_FRONTEND=noninteractive', name, ...words];
}

function joined(said: Said): Ran {
    return { errors: said.errors, exit: said.exit, output: `${said.output}${said.errors}` };
}

// value: a machine of the proofs whose commands a real container runs, as its guest's person, or as root for a step
// the plan authorized.
function handed(dev: Machine, name: string, person: () => Person): void {
    const run: Handle['run'] = async (_context, ...words) => {
        const line = entered(name, person(), inGuest(words));
        return joined(await ran(line));
    };
    const runGiven: Handle['runGiven'] = async (_context, input, ...words) => {
        const bytes = Buffer.concat([
            Buffer.from('spwn-input\n'),
            input.reveal() ?? new Uint8Array(),
        ]);
        const line = entered(name, person(), inGuest(words, 'fed'));
        return joined(await ran(line, bytes));
    };
    Object.defineProperty(dev, 'run', { value: run });
    Object.defineProperty(dev, 'runGiven', { value: runGiven });
}

// value: the plugins of the store over a fresh Ubuntu of a container's own, as the program composes them.
// `given` are more words of `docker run`.
export async function opened(...given: readonly string[]): Promise<Box> {
    const name = `spwn-installed-${crypto.randomUUID()}`;
    const run = 'docker run -d --rm --init --label spwn.real-run --name'.split(' ');
    const started = await ran([...run, name, ...given, image, 'sleep', '1800']);
    const ready =
        started.exit === 0 ? await ran(entered(name, 'root', ['sh', '-c', prepared])) : started;
    const close = (): void => {
        Bun.spawnSync(['docker', 'rm', '-f', name]);
    };
    if (ready.exit !== 0) {
        close();
        throw new Error(`the Ubuntu is not ready: ${ready.errors}`);
    }
    let person: Person = 'guest';
    const part = compose({
        ...readers(),
        escalates,
        root: async (context, machine) => {
            const port = await rootOf(context, machine);
            return {
                authorize: async (...asked) => {
                    const held = await port.authorize(...asked);
                    return {
                        end: held.end,
                        run: async (...step) => {
                            person = 'root';
                            try {
                                return await held.run(...step);
                            } finally {
                                person = 'guest';
                            }
                        },
                    };
                },
            };
        },
        shelf: new Shelf(),
    });
    const dev = newMachine('dev', part);
    handed(dev, name, () => person);
    return {
        close,
        dev,
        rooted: async (line) => await ran(entered(name, 'root', ['sh', '-c', line])),
        typed: async (line) =>
            await ran(entered(name, 'guest', ['timeout', '60', 'bash', '-lc', line])),
    };
}

// value: how long one real install may take, in milliseconds.
export const patience = 300_000;

// value: how long the container of a file may take to go, in milliseconds: Docker removes a real one in seconds, and
// a hook with no bound of its own ends at five.
export const leaving = 60_000;
