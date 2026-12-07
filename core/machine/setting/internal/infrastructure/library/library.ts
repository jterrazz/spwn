import { background } from '../../../../../kernel/confirmation/context.ts';
import { document } from '../../../../../plugin/manifest.ts';
import type { Plugins, Shelf } from '../../application/gateway/contract.ts';
import type { Declared } from '../../domain/setting.ts';

// value: the settings the plugins of the Library declare, read as the plugin brick reads them: every plugin by its
// name, through the one description of the plugin API, so a setting is found in the store the program carries and in
// every source the owner added, whatever folder the engine was started in (plan amendment 201).
export class Library implements Shelf {
    readonly #plugins: Plugins;

    constructor(plugins: Plugins) {
        this.#plugins = plugins;
    }

    // invariant: the first plugin, in the Library's order, whose file declares the name holds the setting; a file that
    // does not fit the plugin API holds none and is passed over, and when no plugin holds the name, the first such
    // file refuses the reading, since the setting may be the one it declares.
    readonly setting = async (name: string): Promise<readonly [Declared, boolean]> => {
        const context = background();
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
            const declared = (manifest.settings ?? []).find((one) => one.name === name);
            if (declared !== undefined) {
                return [{ name, values: declared.values ?? [] }, true];
            }
        }
        const [first] = unfit;
        if (first !== undefined) {
            throw new TypeError(`a plugin of the Library does not fit the plugin API: ${first}`);
        }
        return [{ name: '', values: [] }, false];
    };
}
