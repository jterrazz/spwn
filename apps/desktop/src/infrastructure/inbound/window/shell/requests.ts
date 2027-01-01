import type { Definition } from './definition.ts';
import type { List, Machinefile } from './drafts.ts';
import { pluginName } from './selections.ts';

type Inspect = (list: List, id: string) => Definition | undefined;

// invariant: describe the current file's visible references only. The engine owns inheritance and the plan for a target.
export function explainPlugins(doc: Machinefile, inspect: Inspect) {
    const why = new Map<string, string[]>();
    const missing = new Set<string>();
    const open = new Set<string>();
    let cycle: string[] | undefined;
    let truncated = false;
    function visit(id: string, origin: string) {
        if (open.has(id)) {
            cycle ??= [...open, id];
            return;
        }
        const seen = why.get(id);
        if (seen) {
            if (!seen.includes(origin)) {
                seen.push(origin);
            }
            return;
        }
        if (open.size >= 64 || why.size >= 1000) {
            truncated = true;
            return;
        }
        why.set(id, [origin]);
        const plugin = inspect('plugins', id);
        if (!plugin) {
            missing.add(id);
            return;
        }
        open.add(id);
        for (const dependency of plugin.requires ?? []) {
            visit(dependency, id);
        }
        open.delete(id);
    }
    for (const item of doc.plugins ?? []) {
        visit(pluginName(item), 'This file');
    }
    for (const pack of doc.packs ?? []) {
        const group = inspect('packs', pack);
        if (!group) {
            missing.add(pack);
        }
        for (const id of group?.plugins ?? []) {
            visit(id, pack);
        }
    }
    return { why, cycle, truncated, unknown: [...missing] };
}
