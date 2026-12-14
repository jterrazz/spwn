import type { Manifest } from '../../../../plugin/manifest.ts';
import { plain, says } from '../domain/agented.ts';
import type { Given } from '../domain/agented.ts';

// value: which plugin of a plan holds each skill and each MCP server by its name: the first in the plan's order that
// gives it; and the names of every plugin of the plan.
export type Held = {
    readonly plan: ReadonlySet<string>;
    readonly skills: ReadonlyMap<string, string>;
    readonly servers: ReadonlyMap<string, string>;
};

export function heldOf(
    read: readonly {
        readonly name: string;
        readonly manifest: Pick<Manifest, 'servers' | 'skills'>;
    }[],
): Held {
    const skills = new Map<string, string>();
    const servers = new Map<string, string>();
    for (const one of read) {
        for (const skill of one.manifest.skills ?? []) {
            if (!skills.has(skill.name)) {
                skills.set(skill.name, one.name);
            }
        }
        for (const server of one.manifest.servers ?? []) {
            if (!servers.has(server.name)) {
                servers.set(server.name, one.name);
            }
        }
    }
    return { plan: new Set(read.map((one) => one.name)), servers, skills };
}

// value: the notes that say which skills and servers of the plugin another plugin of the plan holds, one each.
export function heldElsewhere(
    plugin: string,
    manifest: Pick<Manifest, 'servers' | 'skills'>,
    held: Held,
): readonly Given[] {
    const noted = (kind: string, name: string, names: ReadonlyMap<string, string>): Given[] => {
        const holder = names.get(name) ?? plugin;
        return holder === plugin
            ? []
            : [
                  plain(
                      says(
                          plugin,
                          `the ${kind} ${name} is given by ${holder}, so ${plugin} does not place it`,
                      ),
                  ),
              ];
    };
    return [
        ...(manifest.skills ?? []).flatMap((one) => noted('skill', one.name, held.skills)),
        ...(manifest.servers ?? []).flatMap((one) => noted('MCP server', one.name, held.servers)),
    ];
}
