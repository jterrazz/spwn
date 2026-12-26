import { actOf } from './acts.ts';
import type { Act, Ask, Opens } from './acts.ts';
import type { Answer, Fleet, Known, Ran } from './gateway.ts';
import type { Call } from './model.ts';
import { unreadAgain } from './read.ts';
import { isPlanned, replanning } from './replanned.ts';
import { reviewed } from './reviewed.ts';
import type { Shown } from './shown.ts';
import { isStanding, standing } from './stood.ts';
import { machineName, placed, text } from './viewed.ts';
import type { View } from './viewed.ts';

type Again = NonNullable<Extract<Ran, { kind: 'refused' }>['again']>;
type Source = Pick<Fleet, 'built' | 'known' | 'plan' | 'preview' | 'ready' | 'run'>;
// value: `tell` draws what ended an act before it left, which no result of the engine says.
type Asking = {
    readonly ask: Ask;
    readonly opens?: Opens;
    readonly source: Source;
    readonly tell: (said: string) => void;
    readonly view: () => View;
};

type Held = Pick<Fleet, 'run'> & { readonly ask: Ask };
type Shows = Pick<Fleet, 'run'> & {
    readonly ask: (act: Act, left?: AbortSignal) => Promise<Answer | undefined>;
};

const refused = (said: string): Ran => ({ kind: 'refused', said });
// value: the acts asked about one thing as it is now.
const ABOUT_ONE = new Set(['images.delete', 'images.update', 'machines.delete']);

const unread = ({ name }: Call): string =>
    name === 'machines.delete'
        ? unreadAgain('machine', 'was deleted')
        : unreadAgain('image', 'changed');

// value: what an act is about, by the name it is shown by, and whether its question says the doubt.
const nameIn = (call: Call, view: View): string =>
    call.inputs.image === undefined ? machineName(view, text(call, 'name')) : text(call, 'image');
const doubtedIn = (call: Call, view: View): boolean =>
    call.unproved === true || placed(view, text(call, 'name')).machine?.proof === 'unproved';

// value: a machine or an image as it is asked about again: its present name, why, and the mark read with that name. A
// value: doubt that only the refusal knew is answered by the mark of that refusal.
function shownNow(call: Call, again: Again, now: Known, before: string): Shown {
    const { doubt, mark: told, ...why } = again;
    const doubted = doubt === true || now.proof === 'unproved';
    const mark = doubt === true && now.proof !== 'unproved' ? told : now.mark;
    const name = now.name ?? before;
    const renamed = call.shown !== undefined && call.shown.name !== name;
    return {
        ...why,
        ...(mark === undefined ? {} : { mark }),
        ...(doubted && { doubt: true }),
        name,
        ...(renamed && { renamed }),
    };
}

// value: an act a page asks about, with the plan the engine has of it now when it plans it and the page read none.
async function foreseen(act: Act, source: Source, view: View): Promise<Act> {
    return !isPlanned(source, act.call) || act.call.shown?.mark !== undefined
        ? act
        : ((await reviewed(act.call, view, source)) ?? act);
}

// value: what a question that read its thing whole held of it: its mark, its doubt and its name.
function heldAs(now: Known, doubted: boolean, name: string): Shown {
    const mark = now.mark === undefined ? {} : { mark: now.mark };
    return { ...mark, ...(doubted && { doubt: true as const }), name };
}

// invariant: a machine or an image is deleted, or an image replaced, as its question showed it: the name typed leaves
// invariant: once, with the mark read when the question opened. When it changed since, or a doubt was not said yet, the
// invariant: question is asked again for what is there now, its name typed again; nothing is ever sent again on an answer
// invariant: given to another question. An act that showed its plan is held by that plan, and one a page asks without it is
// invariant: asked with it: the yes leaves with that mark.
function showing({ ask, source, tell, view }: Asking, otherwise: Fleet['run']): Shows {
    const { known } = source;
    const reads = new WeakMap<Call, { doubted: boolean; now: Promise<Known | undefined> }>();
    const planned = replanning({ ask, source, view });
    const plans = new WeakMap<Call, Call>();
    async function asked(call: Call, again: Again, now: Known | undefined): Promise<Ran> {
        if (now === undefined) {
            tell(unread(call));
            return refused(unread(call));
        }
        const shown = shownNow(call, again, now, nameIn(call, view()));
        const act = actOf({ ...call, shown }, view(), source.built);
        const answer = await ask(act);
        return answer === undefined
            ? refused(call.name === 'images.update' ? 'Nothing changed.' : 'Nothing was deleted.')
            : await sent(act.call, answer);
    }
    async function sent(call: Call, answer: Answer): Promise<Ran> {
        const ran = await source.run(call, answer);
        return ran.kind === 'refused' && ran.again !== undefined
            ? await asked(call, ran.again, await known?.(call))
            : ran;
    }
    return {
        ask: async (act, left) => {
            if (known !== undefined && ABOUT_ONE.has(act.call.name)) {
                const doubted = doubtedIn(act.call, view());
                reads.set(act.call, { doubted, now: known(act.call) });
            }
            const told = await foreseen(act, source, view());
            if (left?.aborted === true) {
                return;
            }
            plans.set(act.call, told.call);
            return await ask(told);
        },
        run: async (call, answer, ...given) => {
            const read = reads.get(call);
            if (isPlanned(source, call)) {
                return await planned(plans.get(call) ?? call, answer, ...given);
            }
            if (read === undefined) {
                return await otherwise(call, answer, ...given);
            }
            const now = await read.now;
            const name = answer.kind === 'typed' ? answer.name : nameIn(call, view());
            const { doubted } = read;
            if (now === undefined || (now.name !== undefined && now.name !== name)) {
                return await asked({ ...call, shown: { name } }, { changed: true }, now);
            }
            if (now.proof === 'unproved' && !doubted) {
                return await asked({ ...call, shown: { name } }, {}, now);
            }
            return await sent({ ...call, shown: heldAs(now, doubted, name) }, answer);
        },
    };
}

// invariant: every page's act passes here: one that names a machine without a plan of its own is held by that machine. A
// invariant: yes or a name typed is asked only of what the machines say now. The question opens before that is read, and
// invariant: one left meanwhile asks nothing.
export function knowing(asking: Asking): Held {
    const stands = standing(asking);
    const { ask, run } = showing(asking, stands.run);
    return {
        ask: async (act) => {
            if (act.asks === false) {
                return await ask(act);
            }
            const opened = asking.opens?.(act);
            try {
                const refusal = await asking.source.ready?.(act.call);
                if (opened?.signal.aborted === true) {
                    return;
                }
                if (refusal === undefined) {
                    return await (isStanding(act.call)
                        ? stands.ask(act)
                        : ask(act, opened?.signal));
                }
                asking.tell(refusal.said);
                return;
            } finally {
                opened?.close();
            }
        },
        run,
    };
}
