import type { Step } from '../../../../kernel/step/step.ts';
import { sourceOf } from '../../../../plugin/contents.ts';
import type { Manifest, Skill } from '../../../../plugin/manifest.ts';
import {
    blockOwner,
    blocksServer,
    markRead,
    placeOf,
    plain,
    says,
    skillMark,
    unentersServer,
    unplacesSkill,
} from '../domain/agented.ts';
import type { Given, Owner, Placed } from '../domain/agented.ts';
import { blockIn, blockNames, ledgerOf, unpaired } from '../domain/agents.ts';
import type { Agent, Reader } from '../domain/agents.ts';
import type { Home } from './agentry.ts';
import { ledgered, parsed } from './serving.ts';

// value: the ledger of an agent's JSON configuration, read as an object; an absent or unreadable one is empty.
function ledgerIn(agent: Agent, home: Home): Readonly<Record<string, unknown>> {
    return parsed(home.at.get(ledgerOf(agent))) ?? {};
}

// value: each MCP server Spwn wrote for an agent that says the plugin and sum it came from: from its ledger for a JSON
// configuration, from its blocks for a TOML one.
function serversOf(agent: Agent, home: Home): ReadonlyMap<string, Owner> {
    const found = new Map<string, Owner>();
    if (agent.format === 'toml') {
        const seen = home.at.get(agent.config);
        const text = seen?.kind === 'file' ? seen.text : '';
        for (const name of blockNames(text)) {
            const owner = blockOwner(blockIn(text, name) ?? '');
            if (owner !== undefined && !unpaired(text, name)) {
                found.set(name, owner);
            }
        }
        return found;
    }
    for (const [name, value] of Object.entries(ledgerIn(agent, home))) {
        const owner = ledgered(value)?.owner;
        if (owner !== undefined) {
            found.set(name, owner);
        }
    }
    return found;
}

// value: one item Spwn placed for an agent, found on the machine: a skill by its folder's name, and the folder of skills
// that holds it, or an MCP server by its name, and the plugin and sum it was placed from.
export type Found = {
    readonly agent: string;
    readonly name: string;
    readonly owner: Owner;
} & (
    | { readonly folder: string; readonly former: boolean; readonly kind: 'skill' }
    | { readonly kind: 'server' }
);

// invariant: a skill's name read back from a mark of the home is a name a manifest may give, a lowercase word of
// letters, digits and dashes, before any step takes it back: a mark found elsewhere, `..` or a dotted folder, is
// nobody's, and nothing is removed by it.
const skillName = /^[a-z][a-z0-9-]*$/u;

// value: every skill of one folder whose mark names the plugin, by its name.
function skillsIn(folder: string, plugin: string, home: Home): readonly [string, Owner][] {
    const prefix = `${folder}/`;
    const suffix = `/${skillMark}`;
    return [...home.at].flatMap(([path, seen]): [string, Owner][] => {
        const name = path.slice(prefix.length, -suffix.length);
        if (
            seen.kind !== 'file' ||
            !path.startsWith(prefix) ||
            !path.endsWith(suffix) ||
            !skillName.test(name)
        ) {
            return [];
        }
        const { owner } = markRead(seen.text);
        return owner?.plugin === plugin ? [[name, owner]] : [];
    });
}

// value: every item Spwn placed for these agents that says it came from the plugin given: each skill whose mark names
// it, in the folder its agent reads or one an older Spwn placed it in, each JSON entry its ledger gives it, each TOML
// block that says it.
export function ownedOf(plugin: string, agents: readonly Reader[], home: Home): readonly Found[] {
    const found: Found[] = [];
    for (const agent of agents) {
        const { command } = agent;
        const folders = [...(agent.readers.length === 0 ? [] : [agent.skills]), ...agent.former];
        for (const folder of folders) {
            const former = folder !== agent.skills;
            for (const [name, owner] of skillsIn(folder, plugin, home)) {
                found.push({ agent: command, folder, former, kind: 'skill', name, owner });
            }
        }
        for (const [name, owner] of serversOf(agent, home)) {
            if (owner.plugin === plugin) {
                found.push({ agent: command, kind: 'server', name, owner });
            }
        }
    }
    return found;
}

// invariant: an MCP server Spwn wrote for an agent is taken back for the plugin its block or its ledger entry names
// alone: its block between Spwn's markers in a TOML file, its entry by jq as the ledger says Spwn wrote it in a JSON
// one; none where neither is there, where they name another plugin or none, or with no jq.
export function takesServer(
    plugin: string,
    agent: Agent,
    name: string,
    home: Home,
): readonly Step[] {
    if (agent.format === 'toml') {
        const seen = home.at.get(agent.config);
        const block = seen?.kind === 'file' ? blockIn(seen.text, name) : undefined;
        return block !== undefined && blockOwner(block)?.plugin === plugin
            ? [blocksServer(plugin, agent, name, '')]
            : [];
    }
    const kept = ledgered(ledgerIn(agent, home)[name]);
    if (kept === undefined || kept.owner?.plugin !== plugin) {
        return [];
    }
    return home.jq
        ? [unentersServer(plugin, agent, name, kept.entry)]
        : [
              says(
                  plugin,
                  `the machine has no \`jq\`, which takes back the MCP server ${name} from ~/${agent.config}: its entry stays until a plugin that provides \`jq\` brings it`,
              ),
          ];
}

// value: the steps that take back what Spwn placed of the plugin for one agent and its file no longer gives, the
// skills by their names and the servers by theirs; an entry is taken back by jq, which a machine without it lacks.
export function leftBehind(
    plugin: string,
    agent: Agent,
    gone: { readonly skills: readonly Placed[]; readonly servers: readonly string[] },
    home: Home,
): readonly Step[] {
    return [
        ...gone.skills.map((one) => unplacesSkill(plugin, one)),
        ...gone.servers.flatMap((name) => takesServer(plugin, agent, name, home)),
    ];
}

// value: a skill found, as a step takes it back: a folder several agents read names none of them.
function placedAt(agent: Reader, one: { readonly folder: string; readonly name: string }): Placed {
    const shared = one.folder === agent.skills && agent.readers.length > 1;
    return {
        command: shared ? '' : agent.command,
        name: one.name,
        place: `${one.folder}/${one.name}`,
    };
}

// value: what Spwn placed of the plugin, found on the machine, that its file no longer gives, for one agent.
export function goneOf(
    found: readonly Found[],
    agent: Reader,
    manifest: Pick<Manifest, 'servers' | 'skills'>,
): { readonly skills: readonly Placed[]; readonly servers: readonly string[] } {
    const skills = new Set((manifest.skills ?? []).map((one) => one.name));
    const servers = new Set((manifest.servers ?? []).map((one) => one.name));
    const mine = found.filter((one) => one.agent === agent.command);
    return {
        servers: mine
            .filter((one) => one.kind === 'server' && !servers.has(one.name))
            .map((one) => one.name),
        skills: mine
            .filter((one) => one.kind === 'skill')
            .filter((one) => !skills.has(one.name))
            .map((one) => placedAt(agent, one)),
    };
}

// invariant: a skill an older Spwn placed where an agent's makers no longer say it is read moves: the copy there goes
// once the plugin's copy stands, or is placed by the same plan (`stands`), where the agent reads it now. Until then it
// stays, so no agent loses a skill, and a folder without Spwn's mark is the owner's, never looked at.
function movedOf(
    found: readonly Found[],
    agent: Reader,
    manifest: Pick<Manifest, 'skills'>,
    stands: (name: string) => boolean,
): readonly Placed[] {
    const skills = new Set((manifest.skills ?? []).map((one) => one.name));
    return found
        .filter((one) => one.kind === 'skill')
        .filter((one) => one.agent === agent.command && one.former)
        .filter((one) => skills.has(one.name) && stands(one.name))
        .map((one) => placedAt(agent, one));
}

// value: whether the skill stands where the agent reads it, as this plugin's, once the plan ran: its mark is there, or
// its folder is not and the plan places it.
function standing(plugin: string, agent: Agent, skill: Skill, home: Home): boolean {
    const place = placeOf(agent, skill);
    const mark = home.at.get(`${place}/${skillMark}`);
    if (mark?.kind === 'file') {
        return markRead(mark.text).owner?.plugin === plugin;
    }
    const free = (home.at.get(place)?.kind ?? 'none') === 'none';
    return free && home.git && sourceOf(skill) !== undefined;
}

// value: the steps that take back the copies an older Spwn placed elsewhere, once each skill stands where it is read.
export function movings(
    plugin: string,
    manifest: Manifest,
    given: {
        readonly agents: readonly Reader[];
        readonly found: readonly Found[];
        readonly home: Home;
    },
): readonly Given[] {
    return given.agents.flatMap((agent) =>
        movedOf(given.found, agent, manifest, (name) =>
            (manifest.skills ?? []).some(
                (skill) => skill.name === name && standing(plugin, agent, skill, given.home),
            ),
        ).map((one) => plain(unplacesSkill(plugin, one))),
    );
}
