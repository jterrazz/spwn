import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { holder } from '../../../../../plugin/held.ts';
import { document } from '../../../../../plugin/manifest.ts';
import type { Check, Manifest } from '../../../../../plugin/manifest.ts';
import type { Shelf } from '../../application/gateway/checks.ts';

// value: the plugins of the Library as the program hands them: every name, and a plugin's file by its name, its bytes
// and whether a source holds it.
export type Plugins = {
    readonly plugins: (context: Context) => Promise<readonly string[]>;
    readonly plugin: (
        context: Context,
        name: string,
    ) => Promise<readonly [raw: Uint8Array, found: boolean]>;
};

// value: the checks the plugins of the Library declare, read as the setting brick reads their settings: every plugin
// by its name, through the one description of the plugin API, in the store the program carries and in every source
// the owner added.
export class Library implements Shelf {
    readonly #plugins: Plugins;

    constructor(plugins: Plugins) {
        this.#plugins = plugins;
    }

    // invariant: of the plugins whose file declares the name, the one `holder` picks gives the check, as it picks the
    // plugin that holds a setting; a file that does not fit the plugin API gives none and is passed over, and when no
    // plugin gives the name, the first such file refuses the reading, since the check may be the one it declares.
    readonly check = async (name: string): Promise<Check | undefined> => {
        const context = background();
        const read = new Map<string, Manifest>();
        const unfit: string[] = [];
        for (const plugin of await this.#plugins.plugins(context)) {
            const [raw, found] = await this.#plugins.plugin(context, plugin);
            if (!found) {
                continue;
            }
            const [manifest, , refusals] = document.parse(plugin, raw);
            if (manifest === undefined || refusals.length > 0) {
                unfit.push(`${plugin}: ${refusals.sentences().join('; ')}`);
                continue;
            }
            read.set(plugin, manifest);
        }
        const declaring = (manifest: Manifest): Check | undefined =>
            (manifest.checks ?? []).find((one) => one.name === name);
        const held = holder(read, (manifest) => declaring(manifest) !== undefined);
        const given = held === undefined ? undefined : read.get(held);
        const found = given === undefined ? undefined : declaring(given);
        const [first] = unfit;
        if (found === undefined && first !== undefined) {
            throw new TypeError(`a plugin of the Library does not fit the plugin API: ${first}`);
        }
        return found;
    };
}
