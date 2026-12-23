import { sourceOf } from '../../../../plugin/contents.ts';
import type { Skill, Source } from '../../../../plugin/manifest.ts';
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
} from '../domain/agented.ts';
import type { Given, Owner } from '../domain/agented.ts';
import type { Agent } from '../domain/agents.ts';
import { skillMark, untellable } from '../domain/kept.ts';
import type { Kept } from '../domain/taken.ts';
import type { Home } from './agentry.ts';

// value: the steps of a skill whose folder holds Spwn's mark: none when it holds this commit from this plugin and
// sum; otherwise its placing again, a change of what Spwn placed, marked so, whichever plugin the mark names, since
// the plugin that plans it holds the name over the whole file.
function remarked(
    owner: Owner,
    from: Source,
    read: ReturnType<typeof markRead>,
    { placed, told }: { readonly placed: () => readonly Given[]; readonly told: boolean },
): readonly Given[] {
    if (read.holds === markOf(from) && sameOwner(read.owner, owner)) {
        return [];
    }
    return placed().map((given) =>
        isSaid(given.step)
            ? given
            : { changed: markLine(from, owner), step: replacing(given.step, told) },
    );
}

// value: why a skill is not placed again over what stands in its folder, none when it may be.
function whyStays(holds: string, kept: Kept): string | undefined {
    if (holds === '') {
        return `its ${skillMark} no longer says what Spwn placed there`;
    }
    if (kept === untellable) {
        return 'the version Spwn placed there no longer exists, so Spwn cannot tell whether you changed it (to get the new one, delete that folder, then update again)';
    }
    return kept === 'changed' ? 'it changed after Spwn placed it' : undefined;
}

// invariant: a skill is placed for an agent where its folder is absent or holds Spwn's mark of another commit or
// another plugin or sum, the latter a change of what Spwn placed, marked so; one that holds the mark of this commit,
// plugin and sum plans nothing. Only the plugin that holds the skill over the whole file plans it, so a mark of any
// other plugin is written over, never left to freeze what no manifest pins; but a skill changed after Spwn placed it is
// left, and so is one Spwn cannot tell of, one whose mark no longer says what it was placed from, and a folder without the mark, the owner's, and
// the plan says so. One whose mark holds no sum of what was placed is compared by its step, and the plan says it may stay.
// A skill that names no repository is placed by nothing yet, and the plan says so; so is one a machine without `git` would
// have to fetch.
export function skillSteps(owner: Owner, agent: Agent, skill: Skill, home: Home): readonly Given[] {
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
        const read = markRead(mark.text);
        const kept = home.skills.get(place);
        const steps = remarked(owner, from, read, { placed, told: kept !== undefined });
        const why = whyStays(read.holds, kept);
        return steps.length > 0 && why !== undefined
            ? [
                  plain(
                      says(
                          plugin,
                          `~/${place} stays, since ${why}: the skill ${skill.name} is not placed again for ${agent.command}`,
                      ),
                  ),
              ]
            : steps;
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
