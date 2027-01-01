import type { List, Machinefile, PluginUse } from './drafts.ts';

export function countLabel(count: number, unit: string): string {
    return `${count} ${unit}${count === 1 ? '' : 's'}`;
}

export function sizeLabel({ size }: Machinefile) {
    return [
        size?.cpus === undefined ? '' : countLabel(size.cpus, 'core'),
        size?.memory !== undefined && size.memory !== '' ? `${size.memory} RAM` : '',
        size?.disk !== undefined && size.disk !== '' ? `${size.disk} disk` : '',
    ]
        .filter(Boolean)
        .join(' · ');
}

export const pluginName = (item: PluginUse): string =>
    typeof item === 'string' ? item : item.name;
export const methodOf = (item: PluginUse): string =>
    typeof item === 'string' ? '' : (item.via ?? '');

export function parents(doc: Machinefile): string[] {
    const from = doc.extends;
    return typeof from === 'string' ? [from] : (from ?? []);
}

export function hasOptions(item: PluginUse): boolean {
    return typeof item !== 'string' && Object.keys(item).some((k) => k !== 'name' && k !== 'via');
}

export function changeMethod(doc: Machinefile, name: string, via: string): Machinefile {
    if (!doc.plugins) {
        return doc;
    }
    const plugins = doc.plugins.map((item) => {
        if (pluginName(item) !== name || hasOptions(item)) {
            return item;
        }
        return via ? { name, via } : name;
    });
    return { ...doc, plugins };
}

export function withoutList(doc: Machinefile, list: List): Machinefile {
    const next = { ...doc };
    if (list === 'plugins') {
        delete next.plugins;
    } else {
        delete next.packs;
    }
    return next;
}

// invariant: omitting the last item in a child must not silently restore a parent's entire list.
export function toggleEntry(doc: Machinefile, list: List, id: string): Machinefile {
    const items = doc[list] ?? [];
    const includes = items.some((item) => pluginName(item) === id);
    const next = includes ? items.filter((item) => pluginName(item) !== id) : [...items, id];
    const changed = { ...doc };
    if (!next.length && !parents(doc).length) {
        return withoutList(doc, list);
    } else if (list === 'packs') {
        changed.packs = next.map(pluginName);
    } else {
        changed.plugins = next;
    }
    return changed;
}
