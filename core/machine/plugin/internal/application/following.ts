import { compares } from '../../../../extension/filed.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { isWithheld } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { bunned } from '../domain/bunned.ts';
import { stateOf } from '../domain/follow.ts';
import type { Asked, Follow, State } from '../domain/follow.ts';
import { managersOf, way } from '../domain/method.ts';
import { rusted } from '../domain/rusted.ts';
import { names } from '../domain/steps.ts';
import type { Act, Notice } from './planning.ts';
import type { Chosen } from './reading.ts';
import { osOf } from './system.ts';
import type { Waiting } from './system.ts';

export const follows: readonly Follow[] = [bunned, rusted];

type Following = { readonly acts: readonly Act[]; readonly notices: readonly Notice[] };

type Given = {
    readonly acts: readonly Act[];
    readonly chosen: readonly Chosen[];
    readonly records: readonly Install[];
    readonly wait: Waiting;
    readonly wanted?: readonly string[] | undefined;
};

async function stateFor(context: Context, machine: Machine, one: Follow): Promise<State> {
    const ran = await machine.run(context, ...one.asks).catch(() => undefined);
    return ran?.exit === 0 ? stateOf(ran.output) : '';
}

const linuxHere = async (context: Context, machine: Machine, wait: Waiting): Promise<boolean> =>
    (await osOf(context, machine, wait).catch(() => undefined)) === 'linux';

function followOf(manifest: Chosen['manifest'], method: Chosen['method']): Follow | undefined {
    const asked: Asked = {
        manages: managersOf(manifest),
        names: method === undefined ? [] : names(method),
        way: method === undefined ? '' : way(method),
    };
    return follows.find((each) => each.gives(asked));
}

// value: a sentence about a tool, none when there is nothing to say.
const told = (plugin: string, says: string | undefined): readonly Notice[] =>
    says === undefined ? [] : [{ plugin, says }];

// value: what a tool gets of what it needs: its step where the machine says it lacks it or holds a part of it, and what
// is said of another's in its place. One this plan installs (`coming`) has its step wherever nothing stands there.
function standing(one: Follow, plugin: string, state: State, coming: boolean): Following {
    const lacks = state === 'lacks' || state === 'cut' || (coming && ['', 'soon'].includes(state));
    return {
        acts: lacks ? [{ fetched: false, plugin, step: one.put(plugin) }] : [],
        notices:
            coming || state === 'mute' || state === 'untold'
                ? told(plugin, one.met(plugin, state))
                : [],
    };
}

// invariant: what a tool needs beside its package to answer by its name comes with its install, and once, by day, to a
// tool Spwn installed before or one that is there and that the person names. A machine that does not say how it stands
// gets the step of a new install alone, which looks again before it changes anything. A listing counts no such step and
// the night takes none, as for the links of a manager's commands (`linked`).
export async function followed(
    context: Context,
    machine: Machine,
    { acts, chosen, records, wait, wanted = [] }: Given,
): Promise<Following> {
    if (compares(context) || isWithheld(context)) {
        return { acts: [], notices: [] };
    }
    const found: Following[] = [];
    for (const { manifest, method, name: plugin } of chosen) {
        const one = followOf(manifest, method);
        const coming = acts.some((act) => act.plugin === plugin);
        const known = wanted.includes(plugin) || records.some((at) => at.plugin === plugin);
        const asked = one !== undefined && (coming || known);
        if (asked && (await linuxHere(context, machine, wait))) {
            const state = await stateFor(context, machine, one);
            found.push(standing(one, plugin, state, coming));
        }
    }
    return {
        acts: found.flatMap((one) => one.acts),
        notices: found.flatMap((one) => one.notices),
    };
}

// invariant: a removal takes back what followed the install only while it is as Spwn placed it, whole or cut midway.
// Anything else stays and is said, and nothing is said of what is not there.
export async function unfollowed(
    context: Context,
    machine: Machine,
    {
        asked,
        plugin,
        wait,
    }: { readonly asked: Asked; readonly plugin: string; readonly wait: Waiting },
): Promise<Following> {
    const one = follows.find((each) => each.gives(asked));
    if (one === undefined || !(await linuxHere(context, machine, wait))) {
        return { acts: [], notices: [] };
    }
    const state = await stateFor(context, machine, one);
    const ours = ['placed', 'cut', 'unset', 'untold'].includes(state);
    return {
        acts: ours ? [{ fetched: false, plugin, step: one.back(plugin) }] : [],
        notices: told(plugin, one.stays(plugin, state)),
    };
}
