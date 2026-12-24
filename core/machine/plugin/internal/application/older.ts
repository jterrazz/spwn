import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import { sourceOf } from '../../../../plugin/contents.ts';
import type { Manifest, Skill } from '../../../../plugin/manifest.ts';
import { markOf, markRead, placeOf, plain, says } from '../domain/agented.ts';
import type { Given } from '../domain/agented.ts';
import { agents } from '../domain/agents.ts';
import type { Agent, Reader } from '../domain/agents.ts';
import { skillMark } from '../domain/kept.ts';
import { asksOlder, standingRead, takesOlder, unsure } from '../domain/older.ts';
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
        told.set(older.place, ran.exit === 0 ? standingRead(ran.output) : unsure);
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
    const told = home.older.get(older.place) ?? unsure;
    const from = sourceOf(skill);
    const mark = home.at.get(`${older.place}/${skillMark}`)?.text ?? '';
    const other = from === undefined || markRead(mark).holds !== markOf(from);
    return told.is === 'early' && other ? unsure : told;
}

// value: why an older copy stays, as the plan says it.
function reason({ by, is }: Standing): string {
    if (by !== '' && is === 'linked') {
        return `~/${by} leads to it`;
    }
    return by !== '' && is === 'doubted'
        ? `Spwn cannot read ~/${by}, which may lead to it`
        : 'it changed or Spwn cannot tell that it did not';
}

// invariant: a copy that stays is named with what it does and with what a person can do about it.
function stays({ place, plugin }: Older, standing: Standing, then: string): Given {
    const out = 'remove that folder yourself if you no longer want it';
    return plain(says(plugin, `~/${place} stays, since ${reason(standing)}: ${then}; ${out}`));
}

function moving(older: Older, standing: Standing): readonly Given[] {
    if (standing.is === 'same') {
        return [];
    }
    return standing.is === 'early' || standing.is === 'twin'
        ? [plain(takesOlder(older))]
        : [stays(older, standing, `${older.command} may list the skill ${older.name} twice`)];
}

// invariant: a skill an older Spwn placed where an agent's makers no longer say it is read moves: the copy there goes
// once the plugin's copy stands where the agent reads it now, only while it is exactly what Spwn placed, and never when
// it is, by its real place, the new copy or where another path of a folder of skills ends. Else it stays, and the plan says where. A folder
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

// invariant: a skill the plugin no longer gives, or a plugin taken back, takes its older copies back by the same rule, before
// the new copy they are compared with goes: one a person changed stays there too, and the plan says so. An older copy that
// is the new one goes with it, unless the person's own link is all that makes them one.
export function olderGone(
    plugin: string,
    manifest: Pick<Manifest, 'skills'>,
    home: Home,
): readonly Step[] {
    const kept = new Set((manifest.skills ?? []).map((one) => one.name));
    return oldersIn(home.at)
        .filter((older) => older.plugin === plugin && !kept.has(older.name))
        .flatMap((older): readonly Step[] => {
            const { command, name, shared } = older;
            const told = home.older.get(older.place) ?? unsure;
            if (told.is === 'twin') {
                return [takesOlder(older)];
            }
            const mark = home.at.get(`${shared}/${skillMark}`);
            if (told.is === 'same' && mark?.kind === 'file') {
                return [];
            }
            const standing: Standing = told.is === 'same' ? { by: shared, is: 'linked' } : told;
            return [stays(older, standing, `${command} still reads the skill ${name} there`).step];
        });
}

// value: the marks of the older copies whose new copy, of the same plugin, stands: what each says of its day speaks for
// nothing the plugin holds now.
export function outlived(at: ReadonlyMap<string, Seen>): ReadonlySet<string> {
    return new Set(
        oldersIn(at)
            .filter(({ plugin, shared }) => {
                const mark = at.get(`${shared}/${skillMark}`);
                return mark?.kind === 'file' && markRead(mark.text).owner?.plugin === plugin;
            })
            .map(({ place }) => `${place}/${skillMark}`),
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
