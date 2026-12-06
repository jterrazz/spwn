import type { Plan } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { badName, thisMacName, unnamed } from '../../contract/setup.ts';
import type { Setup as Done, Init, Own } from '../../contract/setup.ts';
import type { Folders, Judge, Marker, Name } from './gateway/gateway.ts';

export class Setup {
    readonly #name: Name;
    readonly #folders: Folders;
    readonly #marker: Marker;
    readonly #judge: Judge;

    constructor(name: Name, folders: Folders, marker: Marker, judge: Judge) {
        this.#name = name;
        this.#folders = folders;
        this.#marker = marker;
        this.#judge = judge;
    }

    // invariant: the name is judged before anything is written. The folders of the program's data are made, then the
    // name is kept in the memory of the engine, so a run whose folders fail renames nothing: a second run with the same
    // name changes nothing, one with another name renames, and one with no name keeps the name kept.
    async init(context: Context, input: Init): Promise<Done> {
        const named = await this.#named(context, input);
        const folders = await this.#folders.make(context);
        await this.#name.keep(context, named);
        return { name: named, folders };
    }

    // invariant: the plan of a first run is the run said in its order, judged as the run judges it, with the folders it
    // would make; nothing is kept or made to say it.
    async plan(context: Context, input: Init): Promise<Plan> {
        const named = await this.#named(context, input);
        return {
            steps: [
                "make each folder of the program's data that is not there, and keep the ones that are",
                `keep the name ${named} in the memory of the engine`,
            ],
            writes: this.#folders.planned(),
        };
    }

    // invariant: the marker of the account whose engine runs machines of its own is made here alone, once the call layer
    // let the owner's yes through: one there is kept as it is (QA-FIX-8 ruling).
    async own(context: Context): Promise<Own> {
        const made = await this.#marker.make(context);
        return { marker: this.#marker.planned(), made };
    }

    // invariant: the plan of the marker says its one step and its one write, and makes nothing.
    ownPlan(): Plan {
        const marker = this.#marker.planned();
        return {
            steps: [
                `make the file ${marker}, so the engine of this account runs machines of its own, and keep it when it is there`,
            ],
            writes: [marker],
        };
    }

    async #named(context: Context, input: Init): Promise<string> {
        if (input.name !== '') {
            const judged = this.#judge(input.name);
            if ('name' in judged) {
                return judged.name;
            }
            throw (judged.refused === 'this-mac' ? thisMacName : badName).of(input.name);
        }
        const [kept, found] = await this.#name.get(context);
        if (!found) {
            throw unnamed.of('');
        }
        return kept;
    }
}
