import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { holder } from '../../../../../plugin/held.ts';
import { document } from '../../../../../plugin/manifest.ts';
import type { Manifest, Setting } from '../../../../../plugin/manifest.ts';
import type { Plugins, Shelf } from '../../application/gateway/contract.ts';
import type { Declared } from '../../domain/setting.ts';

// value: the settings the plugins of the Library declare, read as the plugin brick reads them: every plugin by its
// name, through the one description of the plugin API, so a setting is found in the store the program carries and in
// every source the owner added, whatever folder the engine was started in.
export class Library implements Shelf {
    readonly #plugins: Plugins;

    constructor(plugins: Plugins) {
        this.#plugins = plugins;
    }

    // invariant: of the plugins whose file declares the name, the one `holder` picks holds the setting, as the plugin
    // brick picks the plugin that brings a way; a file that does not fit the plugin API holds none and is passed over,
    // and when no plugin holds the name, the first source that cannot be read, or else the first such file, refuses the
    // reading, since the setting may be the one it declares.
    async snapshot(context: Context): Promise<Shelf> {
        const read = new Map<string, Manifest>();
        const unfit: string[] = [];
        const unread: Error[] = [];
        const files = await this.#files(context, (error) => {
            unread.push(error);
        });
        for (const [plugin, raw] of files) {
            const [manifest, , refusals] = document.parse(plugin, raw);
            if (manifest === undefined || refusals.length > 0) {
                unfit.push(`${plugin}: ${refusals.sentences().join('; ')}`);
                continue;
            }
            read.set(plugin, manifest);
        }
        return {
            names: async () =>
                await Promise.resolve(
                    [...read.values()].flatMap((manifest) =>
                        (manifest.settings ?? []).map((entry) => entry.name),
                    ),
                ),
            setting: async (name) => await Promise.resolve(lookup(read, { unfit, unread }, name)),
            unread: unread.map((error) => error.message),
        };
    }

    async #files(
        context: Context,
        unread: (error: Error) => void,
    ): Promise<ReadonlyMap<string, Uint8Array>> {
        const { manifests, plugin, plugins } = this.#plugins;
        if (manifests !== undefined) {
            return await manifests(context, unread);
        }
        const files = new Map<string, Uint8Array>();
        for (const name of await plugins(context, unread)) {
            const [raw, found] = await plugin(context, name);
            if (found) {
                files.set(name, raw);
            }
        }
        return files;
    }

    readonly setting = async (name: string): Promise<readonly [Declared, boolean]> => {
        const shelf = await this.snapshot(background());
        return await shelf.setting(name);
    };
}

function lookup(
    read: ReadonlyMap<string, Manifest>,
    { unfit, unread }: { readonly unfit: readonly string[]; readonly unread: readonly Error[] },
    name: string,
): readonly [Declared, boolean] {
    const declaring = (manifest: Manifest): Setting | undefined =>
        (manifest.settings ?? []).find((one) => one.name === name);
    const held = holder(read, (manifest) => declaring(manifest) !== undefined);
    const declared = held === undefined ? undefined : read.get(held);
    const setting = declared === undefined ? undefined : declaring(declared);
    if (setting !== undefined) {
        return [{ name, values: setting.values ?? [] }, true];
    }
    if (unread[0] !== undefined) {
        throw unread[0];
    }
    const [first] = unfit;
    if (first !== undefined) {
        throw new TypeError(`a plugin of the Library does not fit the plugin API: ${first}`);
    }
    return [{ name: '', values: [] }, false];
}
