import type { Managed } from '../../../../plugin/manager.ts';
import { named } from './places.ts';
import { tooled } from './tooled.ts';

// value: the managers an item of `plugins:` may name a package by, with no plugin file: each a key of `app.install`
// whose value is the one package's name.
const itemManagers: ReadonlySet<string> = new Set<Managed>([
    'apt',
    'brew',
    'bun',
    'cask',
    'mise',
    'uv',
]);

// value: an item named by its manager, `{ cask: tailscale-app }`: the manager, and the package it installs.
export type Item = { readonly manager: string; readonly package: string };

// invariant: an item's package is one its manager names and its manifest may ask: mise is asked a bare tool, no version.
function packageOf(manager: string, written: string): boolean {
    return written !== '' && named(manager, written) && (manager !== 'mise' || tooled(written));
}

// value: the name an item is planned, recorded and shown by, `<manager>:<package>`, which no Library name can be.
export function itemName(item: Item): string {
    return `${item.manager}:${item.package}`;
}

// value: the item a name is, when it is one written by `itemName`; none for a Library name.
export function itemOf(name: string): Item | undefined {
    const at = name.indexOf(':');
    if (at === -1) {
        return undefined;
    }
    const manager = name.slice(0, at);
    const written = name.slice(at + 1);
    return itemManagers.has(manager) && packageOf(manager, written)
        ? { manager, package: written }
        : undefined;
}

// invariant: an item is one key, a manager of `itemManagers`, whose value names one package as that manager names
// one; anything else is no item, and the words say why.
export function itemIn(written: unknown): Item | string | undefined {
    if (typeof written !== 'object' || written === null || Array.isArray(written)) {
        return undefined;
    }
    const keys = Object.keys(written);
    const [manager] = keys;
    if (keys.length !== 1 || manager === undefined || !itemManagers.has(manager)) {
        return undefined;
    }
    const value: unknown = Reflect.get(written, manager);
    if (typeof value !== 'string' || !packageOf(manager, value)) {
        return `\`{ ${manager}: ... }\` names one package as ${manager} names one, and ${JSON.stringify(value)} is none`;
    }
    return { manager, package: value };
}

// value: the manifest an item stands for: a plugin whose one app is the package, installed by its manager alone.
export function itemManifest(item: Item): Uint8Array {
    const install =
        item.manager === 'apt'
            ? `apt: [${JSON.stringify(item.package)}]`
            : `${item.manager}: ${JSON.stringify(item.package)}`;
    return new TextEncoder().encode(
        `kind: plugin\nsummary: ${JSON.stringify(`${item.package}, installed by ${item.manager}, named so in a Machinefile.`)}\napp:\n    install:\n        ${install}\n`,
    );
}
