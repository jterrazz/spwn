import { held } from '../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { writes } from '../../../../kernel/step/step.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import { damaged, deletedBlock, noHome, ownersBlock, Unmanaged } from '../../contract/errors.ts';

const local = new Set([damaged, deletedBlock, noHome, ownersBlock].map((mode) => mode.code));

// value: a sentence of a setting this machine's home refuses, and its way out, with the value never said.
function sentence(refused: FailureError, name: string, machine: string): string {
    const { mode, subject } = refused;
    const cause = refused.said();
    const repair = refused.repair.replaceAll('<name>', name).replaceAll('<machine>', machine);
    return `${subject}: ${mode.when}${cause === '' ? '' : ` (${cause})`}; ${repair}`;
}

function said(error: unknown, name: string, machine: string): string | undefined {
    const refused = held(error);
    return refused !== undefined &&
        (refused.mode instanceof Unmanaged || local.has(refused.mode.code))
        ? sentence(refused, name, machine)
        : undefined;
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
        const why = this.#said(name, error);
        this.#failing.push(why);
        return writes(`cannot ${act} ${name}: ${why}`, ['settings', 'levels', name]);
    }

    // invariant: a file Spwn cannot manage only once the plan runs, on a full disk first, fails its setting alone too;
    // whatever else failed, a block changed since the review among it, is answered `false` and stops the settings after.
    failed(name: string, error: unknown): boolean {
        if (!(held(error)?.mode instanceof Unmanaged)) {
            return false;
        }
        this.#failing.push(this.#said(name, error));
        return true;
    }

    // invariant: a setting that already holds the value asked is said, never a failure.
    kept(name: string, error: unknown): void {
        this.notices.push(this.#said(name, error));
    }

    // value: what the run ends with: what stopped it, after every setting that failed alone.
    failure(stopped?: Error): Error | undefined {
        if (this.#failing.length === 0) {
            return stopped;
        }
        const last = stopped === undefined ? [] : [stopped.message];
        return new Error([...this.#failing, ...last].join('; '), { cause: stopped });
    }

    #said(name: string, error: unknown): string {
        const why = said(error, name, this.#machine);
        if (why === undefined) {
            throw error;
        }
        return why;
    }
}
