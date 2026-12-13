import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { Manifest, Skill } from '../../../../plugin/manifest.ts';
import { stepFailed } from '../../contract/modes.ts';
import {
    blocksServer,
    markOf,
    placeOf,
    placesSkill,
    plain,
    replacing,
    says,
    skillMark,
    unentersServer,
    unplacesSkill,
} from '../domain/agented.ts';
import type { Given } from '../domain/agented.ts';
import { blockIn, ledgerOf } from '../domain/agents.ts';
import type { Agent } from '../domain/agents.ts';
import { parsed, serverSteps } from './serving.ts';

// value: what the home holds at a path asked: a file and its text, a folder, or nothing.
export type Seen = { readonly kind: 'dir' | 'file' | 'none'; readonly text: string };

// value: what one read of the home answered: each path asked, and whether `jq` is on the PATH.
export type Home = { readonly at: ReadonlyMap<string, Seen>; readonly jq: boolean };

// value: the line each path the home is read for opens with, in the output of that one read.
const record = '\n==spwn-home== ';

// invariant: the home is read once per plan, as the user and reading only, by the shell named from the root: each
// path from `$HOME` answered as a file with its text, a folder, or nothing, and whether `jq` is on the PATH. What it
// reads stays in the engine: no step and no sentence of the plan carries a byte of the owner's files.
const reading = [
    `for p; do f="$HOME/$p"`,
    `if [ -f "$f" ]; then printf '\\n==spwn-home== %s file\\n' "$p"; cat "$f"`,
    `elif [ -d "$f" ]; then printf '\\n==spwn-home== %s dir\\n' "$p"`,
    `else printf '\\n==spwn-home== %s none\\n' "$p"; fi; done`,
    `if command -v jq >/dev/null 2>&1; then printf '\\n==spwn-home== jq file\\n'; fi`,
].join('\n');

export async function homeOf(
    context: Context,
    machine: Machine,
    paths: readonly string[],
): Promise<Home> {
    if (paths.length === 0) {
        return { at: new Map(), jq: false };
    }
    const ran = await machine.run(context, '/bin/sh', '-c', reading, 'sh', ...new Set(paths));
    if (ran.exit !== 0) {
        throw stepFailed.of(
            `the home of ${machine.name()} could not be read (exit ${String(ran.exit)})`,
        );
    }
    const at = new Map<string, Seen>();
    let jq = false;
    for (const part of ran.output.split(record).slice(1)) {
        const line = part.indexOf('\n');
        const [path = '', kind = 'none'] = part.slice(0, line === -1 ? undefined : line).split(' ');
        const text = line === -1 ? '' : part.slice(line + 1);
        if (path === 'jq' && !paths.includes('jq')) {
            jq = true;
        } else {
            at.set(path, { kind: kind === 'file' || kind === 'dir' ? kind : 'none', text });
        }
    }
    return { at, jq };
}

// value: every path of the home a plan of these plugins reads for these agents.
export function pathsOf(
    manifests: readonly Manifest[],
    agents: readonly Agent[],
): readonly string[] {
    const paths: string[] = [];
    for (const agent of agents) {
        for (const skill of manifests.flatMap((one) => one.skills ?? [])) {
            paths.push(placeOf(agent, skill), `${placeOf(agent, skill)}/${skillMark}`);
        }
        if (manifests.some((one) => (one.mcp ?? []).length > 0)) {
            paths.push(agent.config, ...(agent.format === 'json' ? [ledgerOf(agent)] : []));
        }
    }
    return paths;
}

// invariant: a skill is placed for an agent where its folder is absent or holds Spwn's mark of another commit, the
// latter a change of what Spwn placed, marked so; one that holds the mark of this commit plans nothing; a folder without
// the mark is the owner's, left, and the plan says so. A skill the plugin holds itself, with no `from`, is placed by
// nothing yet, and the plan says so.
function skillSteps(plugin: string, agent: Agent, skill: Skill, home: Home): readonly Given[] {
    const { from } = skill;
    if (from === undefined) {
        return [
            plain(
                says(
                    plugin,
                    `the skill ${skill.name} names no repository it is taken from, so nothing places it`,
                ),
            ),
        ];
    }
    const place = placeOf(agent, skill);
    const folder = home.at.get(place);
    const mark = home.at.get(`${place}/${skillMark}`);
    if (mark?.kind === 'file') {
        return mark.text.trim() === markOf(from)
            ? []
            : [{ changed: markOf(from), step: replacing(placesSkill(plugin, agent, skill, from)) }];
    }
    if (folder !== undefined && folder.kind !== 'none') {
        return [
            plain(
                says(
                    plugin,
                    `~/${place} is the owner's, with no mark of Spwn's: the skill ${skill.name} is not placed for ${agent.command}`,
                ),
            ),
        ];
    }
    return [plain(placesSkill(plugin, agent, skill, from))];
}

// invariant: a plugin's skills and MCP servers go to every agent of the machine, found by the commands its plugins
// provide; on a machine with no agent they go nowhere, and nothing is planned for them. An agent Spwn knows and does not
// serve yet that a plugin provides gets none of them, and the plan says so.
export function agentSteps(
    plugin: string,
    manifest: Manifest,
    to: {
        readonly agents: readonly Agent[];
        readonly unserved: readonly string[];
        readonly home: Home;
        readonly accounts: ReadonlySet<string>;
    },
): readonly Given[] {
    const skills = manifest.skills ?? [];
    const servers = manifest.mcp ?? [];
    if (skills.length + servers.length === 0) {
        return [];
    }
    return [
        ...to.agents.flatMap((agent) =>
            skills.flatMap((skill) => skillSteps(plugin, agent, skill, to.home)),
        ),
        ...servers.flatMap((server) => serverSteps(plugin, server, to)),
        ...to.unserved.map((command) =>
            plain(
                says(
                    plugin,
                    `${command} is on the machine, and Spwn does not write its skills and MCP servers yet: it gets none of them`,
                ),
            ),
        ),
    ];
}

// invariant: a plugin taken back takes back what Spwn placed of it and nothing else: each skill whose folder holds
// Spwn's mark, each JSON entry still the one the ledger says Spwn wrote, each TOML block between Spwn's markers.
export function agentRemovals(
    plugin: string,
    manifest: Manifest,
    given: { readonly agents: readonly Agent[]; readonly home: Home },
): readonly Step[] {
    return given.agents.flatMap((agent) => [
        ...(manifest.skills ?? [])
            .filter(
                (skill) =>
                    given.home.at.get(`${placeOf(agent, skill)}/${skillMark}`)?.kind === 'file',
            )
            .map((skill) => unplacesSkill(plugin, agent, skill)),
        ...(manifest.mcp ?? []).flatMap((server) => {
            if (agent.format === 'toml') {
                const seen = given.home.at.get(agent.config);
                return seen?.kind === 'file' && blockIn(seen.text, server.name) !== undefined
                    ? [blocksServer(plugin, agent, server.name, '')]
                    : [];
            }
            const written = parsed(given.home.at.get(ledgerOf(agent)))?.[server.name];
            return written === undefined || !given.home.jq
                ? []
                : [unentersServer(plugin, agent, server.name, written)];
        }),
    ]);
}
