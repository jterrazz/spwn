import { actOf } from './acts.ts';
import type { Ask } from './acts.ts';
import type { Answer, Fleet, Known, Ran } from './gateway.ts';
import type { Call } from './model.ts';
import { unreadAgain } from './read.ts';
import { replanning } from './replanned.ts';
import type { Shown } from './shown.ts';
import { machineName, placed, text } from './viewed.ts';
import type { View } from './viewed.ts';

type Again = NonNullable<Extract<Ran, { kind: 'refused' }>['again']>;
type Source = Pick<Fleet, 'built' | 'known' | 'plan' | 'run'>;
// value: `tell` draws what ended an act before it left, which no result of the engine says.
type Asking = {
    readonly ask: Ask;
    readonly source: Source;
    readonly tell: (said: string) => void;
    readonly view: () => View;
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

// invariant: a machine or an image is deleted, or an image replaced, as its question showed it: the name typed leaves
// invariant: once, with the mark read when the question opened. When it changed since, or a doubt was not said yet, the
// invariant: question is asked again for what is there now, its name typed again; nothing is ever sent again on an answer
// invariant: given to another question. An act that removes what only its plan names is held by that plan.
export function knowing({
    ask,
    source,
    tell,
    view,
}: Asking): Pick<Fleet, 'run'> & { readonly ask: Ask } {
    const { known } = source;
    const reads = new WeakMap<Call, { doubted: boolean; now: Promise<Known | undefined> }>();
    const plans = replanning({ ask, source, view });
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
        ask: async (act) => {
            if (plans.holds(act.call)) {
                return await plans.ask(act);
            }
            if (known !== undefined && ABOUT_ONE.has(act.call.name)) {
                const doubted = doubtedIn(act.call, view());
                reads.set(act.call, { doubted, now: known(act.call) });
            }
            return await ask(act);
        },
        run: async (call, answer, ...given) => {
            if (plans.holds(call)) {
                return await plans.run(call, answer, ...given);
            }
            const read = reads.get(call);
            if (read === undefined) {
                return await source.run(call, answer, ...given);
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
            const mark = now.mark === undefined ? {} : { mark: now.mark };
            const shown = { ...mark, ...(doubted && { doubt: true as const }), name };
            return await sent({ ...call, shown }, answer);
        },
    };
}
