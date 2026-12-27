import type { Act, Ask } from './acts.ts';
import { needOf } from './commands.ts';
import type { Fleet, Known, Ran } from './gateway.ts';
import type { Call } from './model.ts';
import { CHANGED } from './replanned.ts';
import { reviewed } from './reviewed.ts';
import { list, machineName, placed } from './viewed.ts';
import type { View } from './viewed.ts';

// value: the acts held by the machines they are on, by the input that names them, none for a setting, whose level does.
const SEATS: Readonly<Record<string, string>> = {
    'machinefile.apply': 'machines',
    'machinefile.follow': 'machine',
    'rules.choose': 'machine',
    'settings.refresh': 'machine',
    'settings.set': '',
    'settings.unset': '',
};

// value: the mark of each machine as its question showed it, or why there is none to answer with.
export type Stood =
    | { readonly marks: Readonly<Record<string, string>> }
    | { readonly said: string };

type Source = Pick<Fleet, 'built' | 'known' | 'plan' | 'preview' | 'run'>;

const refused = (said: string): Ran => ({ kind: 'refused', said });

// invariant: a device is never made again under its name by Spwn, and a level shared by machines names none.
function guestsOf(call: Call, view: View): readonly string[] {
    const seat = SEATS[call.name] ?? '';
    const levelled = call.level?.kind === 'machine' ? [call.level.machine] : [];
    const bare = call.level === undefined && call.inputs.with === undefined;
    const named = seat === '' ? (bare ? list(call, 'for') : levelled) : list(call, seat);
    return named.filter((id) => {
        const { device, machine } = placed(view, id);
        return (
            !['', 'all', 'This Mac', 'this-mac'].includes(id) &&
            (device === undefined || machine !== undefined)
        );
    });
}

export const isStanding = (call: Call): boolean =>
    Object.hasOwn(SEATS, call.name) && needOf(call) === '';

const untold = (now: Known | undefined, name: string): string =>
    now === undefined
        ? `${name} could not be read again. Nothing was done.`
        : `Spwn cannot tell ${name} from another machine made under its name. Nothing was done.`;

// value: the machines an act is on as they are when its question opens.
export async function stoodOf({ known }: Source, call: Call, view: View): Promise<Stood> {
    const guests = known === undefined ? [] : guestsOf(call, view);
    const reads = await Promise.all(
        guests.map(async (name) => await known?.({ inputs: { name }, name: 'machines.show' })),
    );
    const marks: Record<string, string> = {};
    for (const [index, id] of guests.entries()) {
        const mark = reads[index]?.mark;
        if (mark === undefined) {
            return { said: untold(reads[index], machineName(view, id)) };
        }
        marks[id] = mark;
    }
    return { marks };
}

type Asking = { readonly ask: Ask; readonly source: Source; readonly view: () => View };

// value: an act asked about again, with the plan there is now; none when its picks were made on the one before.
async function againOf(act: Act, { source, view }: Asking): Promise<Act | undefined> {
    const { inputs, name } = act.call;
    if (name !== 'machinefile.apply') {
        return act;
    }
    const picked = Object.keys(inputs).some((key) => !['machines', 'seen'].includes(key));
    const machines = list(act.call, 'machines');
    return picked ? undefined : await reviewed({ inputs: { machines }, name }, view(), source);
}

// invariant: an act on a machine leaves with the mark that machine had when its question opened. On one made again since
// invariant: nothing is done, and it is asked again for the machine there is now: a yes is never sent twice. An act on
// invariant: several says how many were done before the one that changed.
export function standing(asking: Asking) {
    const { ask, source, view } = asking;
    const opened = new WeakMap<Call, { readonly act: Act; readonly stood: Promise<Stood> }>();
    const asked: Ask = async (act) => {
        opened.set(act.call, { act, stood: stoodOf(source, act.call, view()) });
        return await ask(act);
    };
    const run: Fleet['run'] = async (call, answer, ...given) => {
        const held = opened.get(call);
        if (held === undefined) {
            return await source.run(call, answer, ...given);
        }
        const stood = await held.stood;
        if ('said' in stood) {
            return refused(stood.said);
        }
        const ran = await source.run({ ...call, marks: stood.marks }, answer, ...given);
        if (ran.kind !== 'refused' || ran.again === undefined) {
            return ran;
        }
        if (ran.completed !== undefined) {
            const count = list(call, 'machines').length;
            return {
                ...ran,
                said: `${ran.completed} of ${count} done. The next one changed since it was shown, and nothing was done on it.`,
            };
        }
        const now = await againOf(held.act, asking);
        const next = now && (await asked({ ...now, body: CHANGED }));
        return now === undefined || next === undefined
            ? refused(CHANGED)
            : await run(now.call, next, ...given);
    };
    return { ask: asked, run };
}
