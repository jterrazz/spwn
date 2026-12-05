import type { Confirmed, Engine, Planned } from '../../../application/gateway/engine.ts';
import type { Begin } from '../../../application/gateway/work.ts';
import type { Calling } from './reached.ts';

/**
 * The plan a sheet shows before its call's word: the `name` typed it is the plan of, and what the engine answered,
 * absent while it is read.
 */
export type Planning = {
    readonly name: string;
    readonly planned?: Planned;
};

// value: the read that plans each call whose plan is shown before its word: an install of plugins shows the steps it
// value: would carry, read by `plugins.plan`, before the name is typed again (plan amendments 139 (Q2), 143 (b), 146).
const PLANS: Readonly<Record<string, string>> = { 'plugins.install': 'plugins.plan' };

/** The read that plans a call before its word, when its plan is shown first; none for any other call. */
export function planOf(action: Calling): string | undefined {
    return action.target === undefined && action.asks.kind === 'name'
        ? PLANS[action.call]
        : undefined;
}

/** Whether the plan of the name typed was shown: read, and not refused. */
export function shown(held: Planning | undefined): held is Planning & {
    readonly planned: Extract<Planned, { readonly state: 'planned' }>;
} {
    return held?.planned?.state === 'planned';
}

// value: what of the desk a plan reads and changes: the call asking its word, and the plan its sheet shows.
type Plannable = {
    readonly asking: Calling | undefined;
    readonly planning: Planning | undefined;
};

// invariant: the plan of the name typed is read once, and held only while the same call still asks, for that name: a
// invariant: sheet left, or another name asked meanwhile, keeps nothing of an answer that comes late.
export function planner<Held extends Plannable>(
    engine: Engine,
    holding: {
        readonly begin: Begin;
        readonly hold: (next: Held) => void;
        readonly now: () => Held;
    },
): (name: string) => void {
    return (name) => {
        const action = holding.now().asking;
        const read = action === undefined ? undefined : planOf(action);
        if (action === undefined || read === undefined || action.asks.kind !== 'name') {
            return;
        }
        const asked = { name };
        holding.hold({ ...holding.now(), planning: asked });
        const { input } = action.asks;
        holding.begin(async () => {
            const answered = await engine.plan({
                arguments: { ...action.arguments, [input]: name },
                call: read,
            });
            if (holding.now().asking === action && holding.now().planning === asked) {
                holding.hold({ ...holding.now(), planning: { name, planned: answered } });
            }
        });
    };
}

// value: the input an install hands back the digest of the plan shown under, which the engine holds against the plan it
// value: reads then, refusing it before root when they differ (plan amendment 150 (a)).
const SEEN = 'seen';

/**
 * What a sheet whose call is planned first answers: nothing until the plan of the name typed was shown; then the
 * word typed, the call made on the name of the plan shown, whatever the first field holds by then, handed the digest
 * of that plan, so the engine runs the plan shown or nothing. Any other call's answer is as it was given.
 */
export function plannedAnswer(
    action: Calling,
    held: Planning | undefined,
    confirmed: Confirmed,
): Confirmed | undefined {
    if (planOf(action) === undefined) {
        return confirmed;
    }
    if (!shown(held) || confirmed.kind !== 'name' || action.asks.kind !== 'name') {
        return undefined;
    }
    return {
        ...confirmed,
        also: { ...confirmed.also, [action.asks.input]: held.name, [SEEN]: held.planned.digest },
    };
}
