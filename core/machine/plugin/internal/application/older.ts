import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { sourceOf } from '../../../../plugin/contents.ts';
import type { Manifest, Skill } from '../../../../plugin/manifest.ts';
import { markOf, markRead, placeOf, plain, says, skillMark } from '../domain/agented.ts';
import type { Given } from '../domain/agented.ts';
import { agents } from '../domain/agents.ts';
import type { Agent, Reader } from '../domain/agents.ts';
import { asksOlder, standingRead, takesOlder } from '../domain/older.ts';
import type { Older, Standing } from '../domain/older.ts';
import type { Home, Seen } from './agentry.ts';
import { skillsIn } from './owning.ts';
import type { Found } from './owning.ts';

// value: every copy of a skill a mark of the home says an older Spwn placed where its agent is no longer said to read it.
function oldersIn(at: ReadonlyMap<string, Seen>): readonly Older[] {
    return agents.flatMap((agent) =>
        agent.former.flatMap((folder) =>
            skillsIn(folder, at).map(([name, { plugin }]) => ({
                command: agent.command,
                name,
                place: `${folder}/${name}`,
                plugin,
                shared: `${agent.skills}/${name}`,
            })),
        ),
    );
}

// invariant: each older copy the read of the home found is read once more, beside the new one, and nothing is on a
// machine that has none; an answer that is no answer is a copy Spwn cannot tell is as it placed it.
export async function oldersOf(
    context: Context,
    machine: Pick<Machine, 'run'>,
    at: ReadonlyMap<string, Seen>,
): Promise<ReadonlyMap<string, Standing>> {
    const told = new Map<string, Standing>();
    for (const older of oldersIn(at)) {
        const ran = await machine.run(context, ...asksOlder(older));
        told.set(older.place, ran.exit === 0 ? standingRead(ran.output) : 'unsure');
    }
    return told;
}

// value: whether the skill stands where the agent reads it, as this plugin's, once the plan ran: its mark is there, or
// its folder is not and the plan places it.
function stands(plugin: string, agent: Agent, skill: Skill, home: Home): boolean {
    const place = placeOf(agent, skill);
    const mark = home.at.get(`${place}/${skillMark}`);
    if (mark?.kind === 'file') {
        return markRead(mark.text).owner?.plugin === plugin;
    }
    const free = (home.at.get(place)?.kind ?? 'none') === 'none';
    return free && home.git && sourceOf(skill) !== undefined;
}

// value: how an older copy stands for the plan: one whose new copy the plan places is told apart when the step runs, but
// one of another commit than that new copy never can be.
function planned(older: Older, skill: Skill, home: Home): Standing {
    const told = home.older.get(older.place) ?? 'unsure';
    const from = sourceOf(skill);
    const mark = home.at.get(`${older.place}/${skillMark}`)?.text ?? '';
    const other = from === undefined || markRead(mark).holds !== markOf(from);
    return told === 'early' && other ? 'unsure' : told;
}

function moving(older: Older, standing: Standing): readonly Given[] {
    const { command, name, place, plugin } = older;
    const twice = `${command} may list the skill ${name} twice`;
    switch (standing) {
        case 'same': {
            return [];
        }
        case 'early':
        case 'twin': {
            return [plain(takesOlder(older))];
        }
        case 'linked': {
            return [
                plain(
                    says(
                        plugin,
                        `~/${place} stays, since another agent reads it through a link: ${twice}`,
                    ),
                ),
            ];
        }
        case 'unsure': {
            return [
                plain(
                    says(
                        plugin,
                        `~/${place} stays, since it changed or Spwn cannot tell that it did not: ${twice}`,
                    ),
                ),
            ];
        }
    }
}

// invariant: a skill an older Spwn placed where an agent's makers no longer say it is read moves: the copy there goes
// once the plugin's copy stands where the agent reads it now, only while it is exactly what Spwn placed, and never when
// it is, by its real place, the new copy or one another agent reads. Else it stays, and the plan says where. A folder
// without Spwn's mark is the owner's, never looked at.
export function movings(
    plugin: string,
    skills: NonNullable<Manifest['skills']>,
    given: { readonly agents: readonly Reader[]; readonly home: Home },
): readonly Given[] {
    const { home } = given;
    const olders = oldersIn(home.at).filter((older) => older.plugin === plugin);
    return given.agents.flatMap((agent) =>
        olders
            .filter((older) => older.command === agent.command)
            .flatMap((older) =>
                skills
                    .filter((skill) => skill.name === older.name)
                    .filter((skill) => stands(plugin, agent, skill, home))
                    .flatMap((skill) => moving(older, planned(older, skill, home))),
            ),
    );
}

// invariant: a plugin changed when an item of it on the machine says another sum. An older copy that stays beside the new
// one says the sum of its own day for ever, so the new one alone speaks for that skill.
export function changedSince(found: readonly Found[], sum: string): boolean {
    const spoken = new Set(
        found.flatMap((one) =>
            one.kind === 'skill' && !one.former ? [`${one.agent} ${one.name}`] : [],
        ),
    );
    return found.some(
        (one) =>
            one.owner.sum !== sum &&
            !(one.kind === 'skill' && one.former && spoken.has(`${one.agent} ${one.name}`)),
    );
}
