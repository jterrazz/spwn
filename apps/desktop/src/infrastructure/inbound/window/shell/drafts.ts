import type { Documents } from '../../../../application/gateway/documents.ts';

export type PluginUse = string | { name: string; via?: string };
type Size = { cpus?: number; memory?: string; disk?: string };

export type Machinefile = {
    [key: string]: unknown;
    kind: string;
    image?: string;
    summary?: string;
    extends?: null | string | string[];
    packs?: string[];
    plugins?: PluginUse[];
    size?: null | Size;
    checks?: Record<string, string>;
};

export type Sized = Machinefile & { image: string; size: Required<Size> };

export type List = 'packs' | 'plugins';
type SavedFile = {
    origin: string;
    doc: Machinefile;
    source?: string;
    baseline?: string;
    fileName?: string;
};
export type Saved = Record<string, SavedFile>;

export function record(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function text(value: unknown): value is string {
    return typeof value === 'string' && value.trim().length > 0;
}

export function uniqueNames(value: unknown): value is string[] {
    return Array.isArray(value) && value.every(text) && new Set(value).size === value.length;
}

function pluginNames(value: unknown): boolean {
    if (!Array.isArray(value)) {
        return false;
    }
    const names = value.map((item: unknown) =>
        record(item) && (item.via === undefined || text(item.via)) ? item.name : item,
    );
    return uniqueNames(names);
}

// invariant: the engine reads just the shape of the defaults. Creation flags can override each quantity.
function validSize(value: unknown): boolean {
    if (value === null) {
        return true;
    }
    return (
        record(value) &&
        Object.entries(value).every(([key, amount]) =>
            key === 'cpus'
                ? Number.isInteger(amount)
                : (key === 'disk' || key === 'memory') && typeof amount === 'string',
        )
    );
}

// value: the device reports capacity in gigabytes. A missing or unusable amount cannot be estimated.
export function gigabytes(amount: string | undefined): number {
    if (amount === undefined || !/^[1-9][0-9]{0,5}[MGT]$/u.test(amount)) {
        return 0;
    }
    const value = Number(amount.slice(0, -1));
    if (amount.endsWith('M')) {
        return value / 1024;
    }
    return amount.endsWith('T') ? value * 1024 : value;
}

export function sized(doc: Machinefile): doc is Sized {
    const { image, size } = doc;
    const disk = gigabytes(size?.disk);
    return (
        text(image) &&
        size?.cpus !== undefined &&
        Number.isSafeInteger(size.cpus) &&
        size.cpus > 0 &&
        gigabytes(size.memory) > 0 &&
        disk > 0 &&
        Number.isInteger(disk)
    );
}

function fields(x: Record<string, unknown>): string {
    if (x.packs !== undefined && !uniqueNames(x.packs)) {
        return 'Use a list of unique names for packs.';
    }
    if (x.plugins !== undefined && !pluginNames(x.plugins)) {
        return 'Use unique plugin names. Each method needs a name and a text value for via.';
    }
    if (x.checks !== undefined && (!record(x.checks) || !Object.values(x.checks).every(text))) {
        return 'Checks need names and text values.';
    }
    return x.summary !== undefined && typeof x.summary !== 'string' ? 'Summary must be text.' : '';
}

// invariant: the owner may be writing a base or configuring an existing device. Only a VM estimate needs both fields.
export function problem(x: unknown): string {
    if (!record(x) || x.kind !== 'machinefile') {
        return 'Expected kind: machinefile.';
    }
    if (
        x.extends !== undefined &&
        x.extends !== null &&
        !text(x.extends) &&
        !uniqueNames(x.extends)
    ) {
        return 'Use one parent or a list of unique parents for extends.';
    }
    if (x.image !== undefined && !text(x.image)) {
        return 'Choose a system image or omit the image field.';
    }
    if (x.size !== undefined && !validSize(x.size)) {
        return 'Use only cpus (an integer), memory and disk (text) in size. Each field is optional.';
    }
    return fields(x);
}

function valid(value: unknown): value is Machinefile {
    return problem(value) === '';
}

export function documentOf(source: string, documents: Documents): unknown {
    if (source.length > 500_000 || new TextEncoder().encode(source).length > 500_000) {
        throw new Error('Choose a YAML file up to 500 KB.');
    }
    return documents.read(source);
}

export function parseDraft(source: string, documents: Documents): Machinefile {
    const doc = documentOf(source, documents);
    if (!valid(doc)) {
        throw new Error(problem(doc));
    }
    return doc;
}

function restore(entry: unknown, documents: Documents): SavedFile | undefined {
    if (!record(entry) || !text(entry.origin) || !valid(entry.doc)) {
        return undefined;
    }
    const saved: SavedFile = { origin: entry.origin, doc: entry.doc };
    try {
        if (text(entry.fileName)) {
            saved.fileName = entry.fileName;
        }
        if (entry.source !== undefined) {
            if (
                !text(entry.source) ||
                !documents.same(parseDraft(entry.source, documents), entry.doc)
            ) {
                return undefined;
            }
            saved.source = entry.source;
        }
        if (entry.baseline !== undefined) {
            if (!text(entry.baseline)) {
                return undefined;
            }
            parseDraft(entry.baseline, documents);
            saved.baseline = entry.baseline;
        }
        return saved;
    } catch {
        return undefined;
    }
}

export function restoreDrafts(source: string, documents: Documents): Saved {
    const data: unknown = JSON.parse(source);
    if (!record(data)) {
        return {};
    }
    const saved: Saved = {};
    for (const [name, entry] of Object.entries(data)) {
        const file = restore(entry, documents);
        if (/^[a-z0-9-]+$/u.test(name) && name !== 'constructor' && file) {
            saved[name] = file;
        }
    }
    return saved;
}
