import type { Plan } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { badName, unnamed } from '../../contract/setup.ts';
import type { Setup as Done, Init } from '../../contract/setup.ts';
import { sound } from '../domain/name.ts';
import type { Folders, Name } from './gateway/gateway.ts';

export class Setup {
    readonly #name: Name;
    readonly #folders: Folders;

    constructor(name: Name, folders: Folders) {
        this.#name = name;
        this.#folders = folders;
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

    async #named(context: Context, input: Init): Promise<string> {
        if (input.name !== '') {
            if (!sound(input.name)) {
                throw badName.of(input.name);
            }
            return input.name;
        }
        const [kept, found] = await this.#name.get(context);
        if (!found) {
            throw unnamed.of('');
        }
        return kept;
    }
}
