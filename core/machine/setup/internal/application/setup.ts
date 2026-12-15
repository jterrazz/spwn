import type { Plan } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { badName, nameTaken, thisMacName, unnamed } from '../../contract/setup.ts';
import type { Setup as Done, Init } from '../../contract/setup.ts';
import type { Folders, Judge, Name, Taken } from './gateway/gateway.ts';

export class Setup {
    readonly #name: Name;
    readonly #folders: Folders;
    readonly #judge: Judge;
    readonly #taken: Taken;

    constructor(name: Name, folders: Folders, judge: Judge, taken: Taken) {
        this.#name = name;
        this.#folders = folders;
        this.#judge = judge;
        this.#taken = taken;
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
    // would make; nothing is kept or made to say it. With no name given and none kept, the plan still answers, saying
    // the name is the one the run is given (E2E-FIX-A #17); the run itself refuses `setup.unnamed` there.
    async plan(context: Context, input: Init): Promise<Plan> {
        const [, kept] = input.name === '' ? await this.#name.get(context) : ['', true];
        const named = kept ? await this.#named(context, input) : 'given with --name';
        return {
            steps: [
                "make each folder of the program's data that is not there, and keep the ones that are",
                `keep the name ${named} in the memory of the engine`,
            ],
            writes: this.#folders.planned(),
        };
    }

    // invariant: a name given is refused when a machine of the fleet holds it, since `machines show` and `machines logs`
    // by that name would answer This Mac and hide that machine (E2E-FIX-A #4).
    async #named(context: Context, input: Init): Promise<string> {
        if (input.name !== '') {
            const judged = this.#judge(input.name);
            if (!('name' in judged)) {
                throw (judged.refused === 'this-mac' ? thisMacName : badName).of(input.name);
            }
            if (await this.#taken(context, judged.name)) {
                throw nameTaken.of(judged.name);
            }
            return judged.name;
        }
        const [kept, found] = await this.#name.get(context);
        if (!found) {
            throw unnamed.of('');
        }
        return kept;
    }
}
