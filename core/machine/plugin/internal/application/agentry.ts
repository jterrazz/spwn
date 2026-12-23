import type { Machine, Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import { sourceOf } from '../../../../plugin/contents.ts';
import type { Manifest, Skill, Source } from '../../../../plugin/manifest.ts';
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
} from '../domain/agented.ts';
import type { Given, Owner } from '../domain/agented.ts';
import { agentFolders, ledgerOf, readersOf } from '../domain/agents.ts';
import type { Agent } from '../domain/agents.ts';
import type { Standing } from '../domain/older.ts';
import { ownGit, ownPath } from '../domain/pathed.ts';
import { heldElsewhere, heldOf } from './holders.ts';
import type { Held } from './holders.ts';
import { changedSince, movings, olderGone, oldersOf } from './older.ts';
import { goneOf, leftBehind, ownedOf } from './owning.ts';
import { serverSteps } from './serving.ts';

// value: what the home holds at a path asked: a file and its text, a folder, or nothing.
export type Seen = { readonly kind: 'dir' | 'file' | 'none'; readonly text: string };

// value: what one read of the home answered: each path asked, whether Spwn finds `jq` and a `git` it can use, whether
// the only `git` is the stub of a Mac without Apple's developer tools, and how each copy of a skill an older Spwn placed
// elsewhere stands beside the new one, by its place.
export type Home = {
    readonly older: ReadonlyMap<string, Standing>;
    readonly at: ReadonlyMap<string, Seen>;
    readonly jq: boolean;
    readonly git: boolean;
    readonly stub: boolean;
};

// value: the line each path the home is read for opens with, in the output of that one read.
const record = '\n==spwn-home== ';

// value: the tools the one read of the home answers for beside its paths.
const tools = ['jq', 'git'] as const;

// value: every folder of skills an agent reads or an older Spwn used, as a pattern of the shell.
const folders = agentFolders.map((folder) => `*/${folder}`).join('|');

// invariant: a skill the person linked to a copy in another folder of skills is not a second copy: the one it leads to
// answers for both, so no step takes the link back.
//
// invariant: the home is read once per plan, as the user and reading only, by the shell named from the root: each
// path from `$HOME` answered as a file with its text, a folder, or nothing, a path with a `*` as every file it names,
// and whether `jq` and `git` are where Spwn finds its programs (`ownGit`); each answer opens with its path then its
// kind, the kind its last word, so a path that holds a space is read whole. What it reads stays in the engine: no step
// and no sentence of the plan carries a byte of the owner's files.
const reading = [
    ownPath,
    `again() { case $1 in */.spwn-skill) if [ -L "\${1%/*}" ]; then case $(cd -P "\${1%/*}/.." && pwd) in ${folders}) return 0 ;; esac; fi ;; esac; return 1; }`,
    'for p; do case $p in',
    `*'*'*) for f in "$HOME"/$p; do if [ -f "$f" ] && ! again "$f"; then printf '\\n==spwn-home== %s file\\n' "\${f#"$HOME"/}"; cat "$f"; fi; done ;;`,
    `*) f="$HOME/$p"`,
    `if [ -f "$f" ]; then printf '\\n==spwn-home== %s file\\n' "$p"; cat "$f"`,
    `elif [ -d "$f" ]; then printf '\\n==spwn-home== %s dir\\n' "$p"`,
    `else printf '\\n==spwn-home== %s none\\n' "$p"; fi ;;`,
    'esac; done',
    `if command -v jq >/dev/null 2>&1; then printf '\\n==spwn-home== jq file\\n'; fi`,
    ...ownGit,
    `if [ -n "$git" ]; then printf '\\n==spwn-home== git file\\n'; elif [ -n "$stub" ]; then printf '\\n==spwn-home== git stub\\n'; fi`,
].join('\n');

export async function homeOf(
    context: Context,
    machine: Pick<Machine, 'name' | 'run'>,
    paths: readonly string[],
): Promise<Home> {
    if (paths.length === 0) {
        return { at: new Map(), git: false, jq: false, older: new Map(), stub: false };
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
        const head = part.slice(0, line === -1 ? undefined : line);
        const last = head.lastIndexOf(' ');
        const [path, kind] =
            last === -1 ? [head, 'none'] : [head.slice(0, last), head.slice(last + 1)];
        const text = line === -1 ? '' : part.slice(line + 1);
        if (tools.some((tool) => tool === path) && !paths.includes(path)) {
            found.add(kind === 'stub' ? kind : path);
        } else {
            at.set(path, { kind: kind === 'file' || kind === 'dir' ? kind : 'none', text });
        }
    }
    const older = await oldersOf(context, machine, at);
    const [git, jq, stub] = [found.has('git'), found.has('jq'), found.has('stub')];
    return { at, git, jq, older, stub };
}

// value: what the one read of the home answers on a machine whose home holds nothing yet, `jq` and `git` on its PATH;
// none for any other command.
export function emptyHome(command: readonly string[]): Ran | undefined {
    if (command[2] !== reading) {
        return undefined;
    }
    const paths = command.slice(4).filter((path) => !path.includes('*'));
    const parts = [
        ...paths.map((path) => `${record}${path} none\n`),
        ...tools.map((tool) => `${record}${tool} file\n`),
    ];
    return { exit: 0, output: parts.join('') };
}

// value: every path of the home a plan of these plugins reads for these agents: each skill's folder and mark, every
// mark of Spwn's in each agent's folder of skills and in those an older Spwn used, and each agent's configuration and
// ledger, so what an earlier file of a plugin placed is found whatever its file holds now, and with no file at all.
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
            ...[agent.skills, ...agent.former].map((folder) => `${folder}/*/${skillMark}`),
            agent.config,
            ...(agent.format === 'json' ? [ledgerOf(agent)] : []),
        );
    }
    return paths;
}

// value: the steps of a skill whose folder holds Spwn's mark: none when it holds this commit from this plugin and
// sum; otherwise its placing again, a change of what Spwn placed, marked so, whichever plugin the mark names, since
// the plugin that plans it holds the name over the whole file.
function remarked(
    owner: Owner,
    from: Source,
    text: string,
    placed: () => readonly Given[],
): readonly Given[] {
    const read = markRead(text);
    if (read.holds === markOf(from) && sameOwner(read.owner, owner)) {
        return [];
    }
    return placed().map((given) =>
        isSaid(given.step)
            ? given
            : { changed: markLine(from, owner), step: replacing(given.step) },
    );
}

// invariant: a skill is placed for an agent where its folder is absent or holds Spwn's mark of another commit or
// another plugin or sum, the latter a change of what Spwn placed, marked so; one that holds the mark of this commit,
// plugin and sum plans nothing. Only the plugin that holds the skill over the whole file plans it, so a mark of any
// other plugin is written over, never left to freeze what no manifest pins; a folder without the mark is the owner's,
// left, and the plan says so. A skill that names no repository is placed by nothing yet, and the plan says so; so is one
// a machine without `git` would have to fetch.
function skillSteps(owner: Owner, agent: Agent, skill: Skill, home: Home): readonly Given[] {
    const { plugin } = owner;
    const from = sourceOf(skill);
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
                          home.stub
                              ? `this Mac has no Git that Spwn can use, so the skill ${skill.name} is not placed for ${agent.command}. Install Apple's developer tools with \`xcode-select --install\`, then plan again`
                              : `the machine has no \`git\`, which fetches the skill ${skill.name} for ${agent.command}: a plugin that provides \`git\` brings it`,
                      ),
                  ),
              ];
    if (mark?.kind === 'file') {
        return remarked(owner, from, mark.text, placed);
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
// with its sum now, and runs only on the word given to the day's apply (DECISIONS of 2026-12-10, FLEET-CONSENT). A
// skill or a server another plugin of the plan holds is placed by that one alone, and the plan says so once.
export function agentSteps(
    owner: Owner,
    manifest: Manifest,
    to: {
        readonly agents: readonly Agent[];
        readonly unserved: readonly string[];
        readonly home: Home;
        readonly accounts: ReadonlySet<string>;
        readonly held?: Held;
    },
): readonly Given[] {
    const { plugin } = owner;
    const held = to.held ?? heldOf([{ manifest, name: plugin }]);
    const skills = manifest.skills ?? [];
    const servers = manifest.servers ?? [];
    const agents = readersOf(to.agents);
    const found = ownedOf(plugin, agents, to.home);
    if (skills.length + servers.length + found.length === 0) {
        return [];
    }
    const mine = (names: ReadonlyMap<string, string>, name: string): boolean =>
        (names.get(name) ?? plugin) === plugin;
    const placed = skills.filter((skill) => mine(held.skills, skill.name));
    const steps = [
        ...heldElsewhere(plugin, manifest, held),
        ...agents
            .filter((agent) => agent.readers.length > 0)
            .map((agent) => ({ ...agent, command: agent.readers.join(' and ') }))
            .flatMap((agent) =>
                placed.flatMap((skill) => skillSteps(owner, agent, skill, to.home)),
            ),
        ...movings(plugin, placed, { agents, home: to.home }),
        ...servers
            .filter((server) => mine(held.servers, server.name))
            .flatMap((server) => serverSteps(owner, server, to)),
        ...[
            ...olderGone(plugin, manifest, to.home),
            ...agents.flatMap((agent) =>
                leftBehind(plugin, agent, goneOf(found, agent, manifest), to.home),
            ),
        ].map((step): Given => ({ changed: owner.sum, step })),
        ...to.unserved.map((command) =>
            plain(
                says(
                    plugin,
                    `${command} is on the machine, and Spwn does not write its skills and MCP servers yet: it gets none of them`,
                ),
            ),
        ),
    ];
    return changedSince(found, owner.sum)
        ? steps.map((given) =>
              isSaid(given.step)
                  ? given
                  : { changed: given.changed ?? owner.sum, step: given.step },
          )
        : steps;
}

// invariant: a plugin taken back takes back what Spwn placed of it and nothing else, by what the machine says alone:
// each skill whose mark names it, each JSON entry its ledger gives it, each TOML block that says it; an item another
// plugin placed, under the same name or not, is left.
export function agentRemovals(
    plugin: string,
    given: { readonly agents: readonly Agent[]; readonly home: Home },
): readonly Step[] {
    const agents = readersOf(given.agents);
    const found = ownedOf(plugin, agents, given.home);
    return [
        ...olderGone(plugin, {}, given.home),
        ...agents.flatMap((agent) =>
            leftBehind(plugin, agent, goneOf(found, agent, {}), given.home),
        ),
    ];
}
