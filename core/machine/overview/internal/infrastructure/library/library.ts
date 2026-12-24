import { byBytes } from '../../../../../kernel/call/json.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { document } from '../../../../../plugin/manifest.ts';
import type { Giver, Givers, Shelf } from '../../application/gateway/checks.ts';

// value: the plugins of the Library as the program hands them: every name, and a plugin's file by its name, its bytes
// and whether a source holds it.
export type Plugins = {
    // value: a source that cannot be read is handed to `unread`, and refuses none of the others.
    readonly plugins: (
        context: Context,
        unread?: (error: Error) => void,
    ) => Promise<readonly string[]>;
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

    // invariant: every plugin whose file declares the name is answered, by name, and none is picked here: a name two
    // plugins give is the reader's to refuse. A file that does not fit the plugin API gives none and is passed over,
    // and when no plugin gives the name, the first source that cannot be read, or else the first such file, refuses the
    // reading, since the check may be the one it declares.
    readonly scan = async (): Promise<Givers> => {
        const context = background();
        const checks = new Map<string, Giver[]>();
        const unfit: string[] = [];
        const unread: Error[] = [];
        const names = await this.#plugins.plugins(context, (error) => {
            unread.push(error);
        });
        for (const plugin of names) {
            const [raw, found] = await this.#plugins.plugin(context, plugin);
            if (!found) {
                continue;
            }
            const [manifest, , refusals] = document.parse(plugin, raw);
            if (manifest === undefined || refusals.length > 0) {
                unfit.push(`${plugin}: ${refusals.sentences().join('; ')}`);
                continue;
            }
            for (const check of manifest.checks ?? []) {
                const group = checks.get(check.name) ?? [];
                group.push({ check, plugin });
                checks.set(check.name, group);
            }
        }
        const [first] = unfit;
        return (name) => {
            const givers = checks.get(name) ?? [];
            if (givers.length === 0 && unread[0] !== undefined) {
                throw unread[0];
            }
            if (givers.length === 0 && first !== undefined) {
                throw new TypeError(
                    `a plugin of the Library does not fit the plugin API: ${first}`,
                );
            }
            return givers.toSorted((one, other) => byBytes(one.plugin, other.plugin));
        };
    };
}
