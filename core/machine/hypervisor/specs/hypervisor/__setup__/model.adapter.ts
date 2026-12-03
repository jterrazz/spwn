import { packageData } from '@spwn/test/data';
import { composeMachine, defineSeed, macos } from '@spwn/test/double';
import type { Machine } from '@spwn/test/double';

import type { Command, Ran } from '../../../../../engine/system/contract/local.ts';
import { Runner } from '../../__setup__/runner.adapter.ts';
import { binary, guests, laid } from './places.ts';

// value: a door whose `tart` is the double of `packages/test`, on a Mac of its systems: a run is answered by the double
// only when it is told the engine's own folder of guests and nothing else of its environment, and any other run, or
// one the double does not answer, is a finding the proof fails on.
export class Model {
    readonly machine: Machine;
    readonly findings: string[] = [];
    readonly runner: Runner;

    constructor(ground: Readonly<Record<string, string>>) {
        this.machine = composeMachine(macos, {
            data: packageData(),
            seeds: [defineSeed({ files: ground })],
        });
        this.runner = new Runner({ [binary]: { answers: (command) => this.answer(command) } });
    }

    answer(command: Command): Ran {
        const want = ['PATH=/usr/bin:/bin:/usr/sbin:/sbin', `TART_HOME=${guests}`];
        const env = command.env ?? [];
        const args = command.args ?? [];
        if (
            command.program !== binary ||
            env.length !== want.length ||
            env.some((one, at) => one !== want[at])
        ) {
            this.findings.push(`tart ${args.join(' ')}: env ${env.join(' ')}`);
            return { errors: '', exit: 127, output: '' };
        }
        try {
            const said = this.machine.run({ argv: ['tart', ...args] });
            return { errors: said.stderr, exit: said.exit, output: said.stdout };
        } catch (error) {
            const why = error instanceof Error ? error.message : String(error);
            this.findings.push(why);
            return { errors: why, exit: 127, output: '' };
        }
    }

    // value: the configuration the double holds for a guest, as its home lays it.
    config(name: string): string {
        return this.machine.snapshot().fs.files[`${this.home()}/${laid(name)}`] ?? '';
    }

    home(): string {
        const config = Object.keys(this.machine.snapshot().fs.files).find((path) =>
            path.includes('/.tart/vms/'),
        );
        return config === undefined ? '' : config.slice(0, config.indexOf('/.tart/vms/'));
    }
}

// value: a model of `tart` holding a guest of each name, the running ones held by a run of `tart`, as a case serves
// them.
export function modelOf(
    held: readonly { readonly name: string; readonly running: boolean }[],
): Model {
    const model = new Model(Object.fromEntries(held.map((guest) => [laid(guest.name), '{}\n'])));
    for (const guest of held.filter((one) => one.running)) {
        model.machine.serve({ env: { MACHINE: guest.name }, process: 'held', program: 'tart' });
    }
    return model;
}
