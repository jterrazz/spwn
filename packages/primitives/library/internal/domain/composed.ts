import { itemsOf } from './parts.ts';
import type { Item } from './parts.ts';

// value: what gives a key of a Machinefile: its value, as JSON, and the file that says it.
type Given = { readonly document: string; readonly file: string };

type From = { readonly from: string };
type Named = From & { readonly name: string };

// value: what a Machinefile is made of once its bases are read, as the brick that plans one says it.
export type Parts = {
    readonly extends: readonly string[];
    readonly image?: Named;
    readonly others: readonly (From & { readonly key: string })[];
    readonly packs: readonly (Named & {
        readonly plugins: readonly { readonly name: string }[];
    })[];
    readonly plugins: readonly Named[];
    readonly protected?: From & { readonly value: boolean };
    readonly scopes?: From & { readonly names: readonly string[] };
    readonly size?: From & {
        readonly cpus?: number;
        readonly disk?: string;
        readonly memory?: string;
    };
};

// value: what a file may ask of Spwn, in the words of the contract of scopes (packages/core/machine/scope).
export const scopes: ReadonlyMap<string, string> = new Map([
    ['machines:view', 'it looks at the machines'],
    ['machines:use', 'it also starts and stops them, and runs commands in them'],
    ['machines:manage', 'it also creates, changes and deletes them'],
]);

// value: one item of a list: its name whole, then its version, or the manager that gives it.
function itemSaid({ beside = {}, by, item, name }: Item): string {
    if (by !== 'name') {
        return `${item} by ${by}`;
    }
    const more = Object.entries(beside).map(([key, value]) =>
        key === 'version' ? String(value) : `${key} ${String(value)}`,
    );
    return [name?.toString() ?? item, ...more].join(' ');
}

function sizeSaid({
    cpus,
    disk,
    memory,
}: Omit<NonNullable<Parts['size']>, 'from'> = {}): readonly string[] {
    return [
        ...(cpus === undefined ? [] : [`${String(cpus)} processors`]),
        ...(memory === undefined ? [] : [`${memory} of memory`]),
        ...(disk === undefined ? [] : [`${disk} of disk`]),
    ];
}

function packSaid({ name, plugins }: Parts['packs'][number]): string {
    const held = plugins.map((one) => one.name).join(', ');
    return held === '' ? name : `${name} (${held})`;
}

function pluginsSaid(parts: Parts, given: Given | undefined): readonly string[] {
    const source = /^@(?<source>[^/]+)\//u.exec(given?.file ?? '')?.groups?.source ?? '';
    const items = given === undefined ? undefined : itemsOf(given.document, source);
    return items?.map(itemSaid) ?? parts.plugins.map((one) => one.name);
}

// value: what a Machinefile comes to once its bases are read, each part in one sentence that names the file it comes
// from when it is another.
export function composed(
    name: string,
    parts: Parts,
    given: ReadonlyMap<string, Given>,
): readonly string[] {
    const from = (file: string | undefined): string =>
        file === undefined || file === name ? '' : `, from ${file}`;
    const said = (title: string, says: readonly string[], file?: string): string =>
        says.length === 0 ? `${title}: none` : `${title}: ${says.join('; ')}${from(file)}`;
    const { image, others, packs, plugins, scopes: asked, size } = parts;
    const guard = parts.protected;
    return [
        said('Base', parts.extends),
        said('Image', image === undefined ? [] : [image.name], image?.from),
        said('Size', sizeSaid(size), size?.from),
        said(
            'What it may ask of Spwn',
            (asked?.names ?? []).map((one) => scopes.get(one) ?? one),
            asked?.from,
        ),
        said(
            'Protected from deletion',
            guard === undefined ? [] : [guard.value ? 'yes' : 'no'],
            guard?.from,
        ),
        said('Packs', packs.map(packSaid), packs[0]?.from),
        said('Plugins', pluginsSaid(parts, given.get('plugins')), plugins[0]?.from),
        said(
            'Other keys',
            others.map((one) => `${one.key}${from(one.from)}`),
        ),
    ];
}
