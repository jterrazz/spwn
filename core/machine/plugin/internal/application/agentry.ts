import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { Manifest, Skill } from '../../../../plugin/manifest.ts';
import { stepFailed } from '../../contract/modes.ts';
import {
    isSaid,
    markLine,
    markOf,
    markRead,
    placeOf,
    placesSkill,
    plain,
    replacing,
    sameOwner,
    says,
    skillMark,
    unplacesSkill,
} from '../domain/agented.ts';
import type { Given, Owner } from '../domain/agented.ts';
import { ledgerOf } from '../domain/agents.ts';
import type { Agent } from '../domain/agents.ts';
import { goneOf, leftBehind, ownedOf, takesServer } from './owning.ts';
import { serverSteps } from './serving.ts';

// value: what the home holds at a path asked: a file and its text, a folder, or nothing.
export type Seen = { readonly kind: 'dir' | 'file' | 'none'; readonly text: string };

// value: what one read of the home answered: each path asked, and whether `jq` and `git` are on the PATH.
export type Home = {
    readonly at: ReadonlyMap<string, Seen>;
    readonly jq: boolean;
    readonly git: boolean;
};

// value: the line each path the home is read for opens with, in the output of that one read.
const record = '\n==spwn-home== ';

// value: the tools the one read of the home answers for beside its paths.
const tools = ['jq', 'git'] as const;

// invariant: the home is read once per plan, as the user and reading only, by the shell named from the root: each
// path from `$HOME` answered as a file with its text, a folder, or nothing, a path with a `*` as every file it names,
// and whether `jq` and `git` are on the PATH; on macOS `/usr/bin/git` counts only once the developer tools are there,
// since without them it is the stub that asks to install them, and it is never run to find out. What it reads stays in
// the engine: no step and no sentence of the plan carries a byte of the owner's files.
const reading = [
    'for p; do case $p in',
    `*'*'*) for f in "$HOME"/$p; do if [ -f "$f" ]; then printf '\\n==spwn-home== %s file\\n' "\${f#"$HOME"/}"; cat "$f"; fi; done ;;`,
    `*) f="$HOME/$p"`,
    `if [ -f "$f" ]; then printf '\\n==spwn-home== %s file\\n' "$p"; cat "$f"`,
    `elif [ -d "$f" ]; then printf '\\n==spwn-home== %s dir\\n' "$p"`,
    `else printf '\\n==spwn-home== %s none\\n' "$p"; fi ;;`,
    'esac; done',
    `if command -v jq >/dev/null 2>&1; then printf '\\n==spwn-home== jq file\\n'; fi`,
    'g=$(command -v git 2>/dev/null || true)',
    `if [ -n "$g" ] && { [ "$g" != /usr/bin/git ] || [ "$(uname -s)" != Darwin ] || xcode-select -p >/dev/null 2>&1; }; then printf '\\n==spwn-home== git file\\n'; fi`,
].join('\n');

export async function homeOf(
    context: Context,
    machine: Pick<Machine, 'name' | 'run'>,
    paths: readonly string[],
): Promise<Home> {
    if (paths.length === 0) {
        return { at: new Map(), git: false, jq: false };
    }
    const ran = await machine.run(context, '/bin/sh', '-c', reading, 'sh', ...new Set(paths));
    if (ran.exit !== 0) {
        throw stepFailed.of(
            `the home of ${machine.name()} could not be read (exit ${String(ran.exit)})`,
        );
    }
    const at = new Map<string, Seen>();
    const found = new Set<string>();
    for (const part of ran.output.split(record).slice(1)) {
        const line = part.indexOf('\n');
        const [path = '', kind = 'none'] = part.slice(0, line === -1 ? undefined : line).split(' ');
        const text = line === -1 ? '' : part.slice(line + 1);
        if (tools.some((tool) => tool === path) && !paths.includes(path)) {
            found.add(path);
        } else {
            at.set(path, { kind: kind === 'file' || kind === 'dir' ? kind : 'none', text });
        }
    }
    return { at, git: found.has('git'), jq: found.has('jq') };
}

// value: every path of the home a plan of these plugins reads for these agents: each skill's folder and mark, every
// mark of Spwn's in each agent's folder of skills, and each agent's configuration and ledger, so what an earlier file
// of a plugin placed is found whatever its file holds now, and with no file at all.
export function pathsOf(
    manifests: readonly Pick<Manifest, 'skills'>[],
    agents: readonly Agent[],
): readonly string[] {
    const paths: string[] = [];
    for (const agent of agents) {
        for (const skill of manifests.flatMap((one) => one.skills ?? [])) {
            paths.push(placeOf(agent, skill), `${placeOf(agent, skill)}/${skillMark}`);
        }
        paths.push(
            `${agent.skills}/*/${skillMark}`,
            agent.config,
            ...(agent.format === 'json' ? [ledgerOf(agent)] : []),
        );
    }
    return paths;
}

// invariant: a skill is placed for an agent where its folder is absent or holds Spwn's mark of another commit or
// another plugin or sum, the latter a change of what Spwn placed, marked so; one that holds the mark of this commit,
// plugin and sum plans nothing; a folder without the mark is the owner's, left, and the plan says so. A skill the
// plugin holds itself, with no `from`, is placed by nothing yet, and the plan says so; so is one a machine without
// `git` would have to fetch.
function skillSteps(owner: Owner, agent: Agent, skill: Skill, home: Home): readonly Given[] {
    const { plugin } = owner;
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
    const placed = (): readonly Given[] =>
        home.git
            ? [plain(placesSkill(owner, agent, skill, from))]
            : [
                  plain(
                      says(
                          plugin,
                          `the machine has no \`git\`, which fetches the skill ${skill.name} for ${agent.command}: a plugin that provides \`git\` brings it`,
                      ),
                  ),
              ];
    if (mark?.kind === 'file') {
        const read = markRead(mark.text);
        if (read.holds === markOf(from) && sameOwner(read.owner, owner)) {
            return [];
        }
        return placed().map((given) =>
            isSaid(given.step)
                ? given
                : { changed: markLine(from, owner), step: replacing(given.step) },
        );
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
    return placed();
}

// invariant: a plugin's skills and MCP servers go to every agent of the machine, found by the commands its plugins
// provide; on a machine with no agent they go nowhere, and nothing is planned for them. An agent Spwn knows and does not
// serve yet that a plugin provides gets none of them, and the plan says so. What Spwn placed of the plugin that its file
// no longer gives, a skill or a server dropped or renamed, is taken back. A plugin of which an item on the machine says
// another sum changed since it was placed: every step it plans then writes what its file changed, so each is marked
// with its sum now, and runs only on the word given to the day's apply (DECISIONS of 2026-12-10, FLEET-CONSENT).
export function agentSteps(
    owner: Owner,
    manifest: Manifest,
    to: {
        readonly agents: readonly Agent[];
        readonly unserved: readonly string[];
        readonly home: Home;
        readonly accounts: ReadonlySet<string>;
    },
): readonly Given[] {
    const { plugin } = owner;
    const skills = manifest.skills ?? [];
    const servers = manifest.mcp ?? [];
    const found = ownedOf(plugin, to.agents, to.home);
    if (skills.length + servers.length + found.length === 0) {
        return [];
    }
    const steps = [
        ...to.agents.flatMap((agent) =>
            skills.flatMap((skill) => skillSteps(owner, agent, skill, to.home)),
        ),
        ...servers.flatMap((server) => serverSteps(owner, server, to)),
        ...to.agents.flatMap((agent) =>
            leftBehind(plugin, agent, goneOf(found, agent, manifest), to.home).map(
                (step): Given => ({ changed: owner.sum, step }),
            ),
        ),
        ...to.unserved.map((command) =>
            plain(
                says(
                    plugin,
                    `${command} is on the machine, and Spwn does not write its skills and MCP servers yet: it gets none of them`,
                ),
            ),
        ),
    ];
    const changed = found.some((one) => one.owner.sum !== owner.sum);
    return changed
        ? steps.map((given) =>
              isSaid(given.step)
                  ? given
                  : { changed: given.changed ?? owner.sum, step: given.step },
          )
        : steps;
}

// invariant: a plugin taken back takes back what Spwn placed of it and nothing else: each skill whose folder holds
// Spwn's mark, each JSON entry still the one the ledger says Spwn wrote, each TOML block between Spwn's markers, and
// each item an earlier file of it placed that its file no longer gives. A plugin the Library no longer gives, or whose
// file gives no skill and no server, is taken back by what the machine says alone: every item that names it.
export function agentRemovals(
    plugin: string,
    manifest: Pick<Manifest, 'mcp' | 'skills'>,
    given: { readonly agents: readonly Agent[]; readonly home: Home },
): readonly Step[] {
    const found = ownedOf(plugin, given.agents, given.home);
    return given.agents.flatMap((agent) => [
        ...(manifest.skills ?? [])
            .filter(
                (skill) =>
                    given.home.at.get(`${placeOf(agent, skill)}/${skillMark}`)?.kind === 'file',
            )
            .map((skill) => unplacesSkill(plugin, agent, skill.name)),
        ...(manifest.mcp ?? []).flatMap((server) =>
            takesServer(plugin, agent, server.name, given.home),
        ),
        ...leftBehind(plugin, agent, goneOf(found, agent, manifest), given.home),
    ]);
}
