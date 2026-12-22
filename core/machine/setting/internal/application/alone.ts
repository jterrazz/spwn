import { held } from '../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { writes } from '../../../../kernel/step/step.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import { damaged, deletedBlock, noHome, notApplied, ownersBlock } from '../../contract/errors.ts';
import { unmanageable } from './text.ts';

const local = new Set([damaged, deletedBlock, noHome, ownersBlock].map((mode) => mode.code));

// value: a sentence of a setting this machine's home refuses, and its way out, with the value never said.
function sentence(refused: FailureError, name: string, machine: string): string {
    const { mode, subject } = refused;
    const cause = refused.said();
    const repair = refused.repair.replaceAll('<name>', name).replaceAll('<machine>', machine);
    return `${subject}: ${mode.when}${cause === '' ? '' : ` (${cause})`}; ${repair}`;
}

function said(error: unknown, name: string, machine: string): string {
    const refused = held(error);
    const unread = refused?.mode.code === notApplied.code && unmanageable(refused.unwrap());
    if (refused === undefined || !(unread || local.has(refused.mode.code))) {
        throw error;
    }
    return sentence(refused, name, machine);
}

// value: the settings of one plan that this machine's home refuses.
export class Alone {
    readonly #failing: string[] = [];
    readonly #machine: string;
    readonly notices: string[] = [];

    constructor(machine: string) {
        this.#machine = machine;
    }

    // invariant: only what the home of this machine holds makes a setting fail alone. A wrong value or an unknown name
    // is a fault of the file and refuses the whole plan, and so does a machine that does not answer. The step is shown
    // and digested as any other, so what a person reviewed is what fails.
    failing(name: string, act: 'set' | 'take back', error: unknown): Step {
        const why = said(error, name, this.#machine);
        this.#failing.push(why);
        return writes(`cannot ${act} ${name}: ${why}`, ['settings', 'levels', name]);
    }

    // invariant: a setting that already holds the value asked is said, never a failure.
    kept(name: string, error: unknown): void {
        this.notices.push(said(error, name, this.#machine));
    }

    failure(): Error | undefined {
        return this.#failing.length === 0 ? undefined : new Error(this.#failing.join('; '));
    }
}
