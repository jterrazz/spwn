import { tellSource } from '../../../../../engine/host/told.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held as failed, refused as refusal } from '../../../../../kernel/failure/failure.ts';
import { document } from '../../../../../plugin/manifest.ts';
import type { Manifest } from '../../../../../plugin/manifest.ts';
import { serversOf } from '../../../../../plugin/servers.ts';
import { unfit } from '../../../contract/modes.ts';
import type { Library } from '../../application/gateway/gateway.ts';
import { runs, source } from '../../application/source.ts';
import { textOf } from '../../domain/filed.ts';
import { scriptFiles, unshipped, withInstallers } from '../../domain/installers.ts';
import { itemManifest, itemOf } from '../../domain/item.ts';
import { packDocument } from '../../domain/pack.ts';
import { unreached } from '../../domain/places.ts';
import { unreachedServers } from '../../domain/served.ts';
import { quoted } from '../../domain/written.ts';

// value: a plugin's file of the Library by its name, as the program hands it: its bytes, and whether a source holds
// it.
export type Read = (
    context: Context,
    name: string,
) => Promise<readonly [raw: Uint8Array, found: boolean]>;

export type Names = Library['plugins'];

// value: the bytes of one file the store keeps for a plugin, by the path the plugin's file names it by, as the
// program hands them; none when the store holds no such file.
export type Kept = (
    context: Context,
    plugin: string,
    from: string,
) => Promise<Uint8Array | undefined>;

// invariant: a file its source refuses, a link or one others can write, refuses the plugin in the words of the source,
// which name the file and what sets it right; one that is not there is none, for the caller to say.
async function beside(
    context: Context,
    kept: Kept | undefined,
    name: string,
    from: string,
): Promise<Uint8Array | undefined> {
    try {
        return await kept?.(context, name, from);
    } catch (error) {
        const why = failed(error);
        if (why?.mode.type !== refusal) {
            return undefined;
        }
        const said = why.said() === '' ? why.message : why.said();
        throw unfit.of(`${name}: cannot read its file ${quoted(from)}: ${said}`);
    }
}

// value: every file a manifest takes from beside its file, in the order of its `files`, read: from the store for a plugin of the
// store, from its source's folder beside it otherwise; and one sentence for each neither gives.
async function taken(
    context: Context,
    kept: Kept | undefined,
    name: string,
    manifest: Manifest,
): Promise<readonly [files: readonly Uint8Array[], said: readonly string[]]> {
    const held: Uint8Array[] = [];
    const said: string[] = [];
    for (const file of manifest.files ?? []) {
        const bytes = await beside(context, kept, name, file.from);
        if (bytes === undefined) {
            said.push(
                `its file ${quoted(file.from)} is read neither from the store nor from the folder beside the plugin's file in its source, so what it puts on a machine cannot be consented to`,
            );
        } else if (textOf(bytes) === undefined) {
            said.push(
                `its file ${quoted(file.from)} is no text of at most 64 KiB, in UTF-8 with no NUL: a file is placed as text`,
            );
        } else {
            held.push(bytes);
        }
    }
    return [held, said];
}

// invariant: the engine looks in the built-in store first for bare names.
// Refuse a collision so a missing local installer cannot pick up the store's script.
async function installers(
    context: Context,
    kept: Kept | undefined,
    name: string,
    manifest: Manifest,
): Promise<ReadonlyMap<string, Uint8Array>> {
    const scripts = new Map<string, Uint8Array>();
    for (const from of scriptFiles(manifest)) {
        if (!name.includes('/') && (await kept?.(context, `@spwn/${name}`, from)) !== undefined) {
            throw unfit.of(
                `${name}: installer ${quoted(from)} also exists in @spwn/${name}: rename this plugin, or name it by its source, @<source>/${name}`,
            );
        }
        const bytes = await beside(context, kept, name, from);
        if (bytes !== undefined) {
            scripts.set(from, bytes.slice());
        }
    }
    return scripts;
}

// value: the manifest with the servers its `mcpServers` file gives, and that file's bytes, which the plugin's digest
// holds; the sentences that refuse it otherwise: a file the store does not give, or one `serversOf` refuses.
async function served(
    context: Context,
    kept: Kept | undefined,
    name: string,
    manifest: Manifest,
): Promise<readonly [manifest: Manifest, file: Uint8Array | undefined, said: readonly string[]]> {
    const { mcp } = manifest;
    if (mcp === undefined) {
        return [manifest, undefined, []];
    }
    const bytes = await beside(context, kept, name, mcp.from);
    if (bytes === undefined) {
        return [
            manifest,
            undefined,
            [
                `its MCP servers' file ${quoted(mcp.from)} is not read from the store's folder, so what it puts on a machine cannot be consented to`,
            ],
        ];
    }
    const [servers, said] = serversOf(bytes, mcp);
    const placed = said.length > 0 ? said : unreachedServers(servers);
    return [{ ...manifest, servers }, bytes, placed];
}

// value: the bytes of a plugin's file by its name, and whether a source holds it: an item named by its manager is the
// manifest it stands for, and no source is asked for it.
async function rawOf(
    context: Context,
    read: Read | undefined,
    name: string,
): Promise<readonly [raw: Uint8Array, found: boolean]> {
    const item = itemOf(name);
    if (item !== undefined) {
        return [itemManifest(item), true];
    }
    return read === undefined ? [new Uint8Array(), false] : await read(context, name);
}

// invariant: a pack's file is read through the one description of a pack: one that does not fit it, a setting or a
// pack named in it included, is refused whole, every sentence of its refusal said.
function pluginsOf(name: string, raw: Uint8Array): readonly string[] {
    const [given, , refusals] = packDocument.parse(name, raw);
    if (refusals.length > 0 || given === undefined) {
        throw unfit.of(`${name}: ${refusals.sentences().join('; ')}`);
    }
    return given.plugins;
}

// invariant: a plugin's file is read through the one description of the plugin API: one that does not fit it is
// refused, every sentence of its refusal said, and never read in part. One that fits and names a place no plugin may
// reach is refused the same way, every place said, before anything of it is written, fetched or run; and so is one
// that takes a file the store does not give, or any file when no reader of the store is handed, since the owner
// consents to bytes that were read; the servers' file is one of them, summed after the settings' files. A file is read
// from the store only by a path the places allow. An item named by its manager (`cask:tailscale-app`) is read as the
// manifest it stands for, through the same description, and no source is asked for it.
export function files(
    read: Read | undefined,
    names: Names | undefined,
    kept: Kept | undefined,
    pack: Read | undefined,
): Library {
    return {
        pack: async (context, name) => {
            const [raw, found] =
                pack === undefined ? [new Uint8Array(), false] : await pack(context, name);
            tellSource(context, 'pack', name, raw);
            return found ? pluginsOf(name, raw) : undefined;
        },
        plugin: async (context, name) => {
            const [raw, found] = await rawOf(context, read, name);
            if (!found) {
                return [undefined, false, '', ''];
            }
            const [manifest, root, refusals] = document.parse(name, raw);
            const said: readonly string[] =
                refusals.length > 0 || manifest === undefined
                    ? refusals.sentences()
                    : [...unreached(manifest), ...unshipped(name, manifest)];
            if (said.length > 0 || manifest === undefined || root === null) {
                throw unfit.of(`${name}: ${said.join('; ')}`);
            }
            const [given, file, refused] = await served(context, kept, name, manifest);
            if (refused.length > 0) {
                throw unfit.of(`${name}: ${refused.join('; ')}`);
            }
            const [held, unread] = await taken(context, kept, name, manifest);
            if (unread.length > 0) {
                throw unfit.of(`${name}: ${unread.join('; ')}`);
            }
            const whole: Manifest = held.length === 0 ? given : { ...given, contents: held };
            const scripts = await installers(context, kept, name, whole);
            const inputs = [...held, ...(file === undefined ? [] : [file]), ...scripts.values()];
            return [
                withInstallers(name, whole, scripts),
                true,
                source(raw, inputs),
                runs(root, inputs),
            ];
        },
        plugins: async (context, unread) =>
            names === undefined ? [] : await names(context, unread),
    };
}
