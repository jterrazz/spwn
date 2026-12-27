import type { Act, Ask } from './acts.ts';
import { needOf, PLANNED } from './commands.ts';
import type { Fleet, Ran } from './gateway.ts';
import type { Call } from './model.ts';
import { reviewed } from './reviewed.ts';
import { UPDATE } from './updated.ts';
import type { View } from './viewed.ts';

export const CHANGED = 'It changed since it was shown. Nothing was done.';

const refused = (said: string): Ran => ({ kind: 'refused', said });

type Asking = {
    readonly ask: Ask;
    readonly source: Pick<Fleet, 'built' | 'plan' | 'run'>;
    readonly view: () => View;
};

// value: whether an act is held by the plan its question showed.
export const isPlanned = ({ plan }: Pick<Fleet, 'plan'>, call: Call): boolean =>
    plan !== undefined && PLANNED.has(call.name) && needOf(call) === '';

// value: a plan asked about again: its exact steps in the open, but an update's, whose lines say each version already.
function changedOf(now: Act): Act {
    const { exact, ...open } = now;
    return exact === undefined || now.call.name === UPDATE
        ? { ...now, body: CHANGED }
        : { ...open, body: CHANGED, consequences: exact.map((text) => ({ text })) };
}

// invariant: an act leaves with the mark of the plan its question showed, and never without one. When the engine says
// invariant: that it changed since, nothing was done: its plan is read again and asked in the place of the first, its
// invariant: name typed again. A yes is never sent twice.
export function replanning({ ask, source, view }: Asking): Fleet['run'] {
    const run: Fleet['run'] = async (call, answer, ...given) => {
        if (call.shown?.mark === undefined) {
            return refused('What this would do was not shown. Nothing was done.');
        }
        const ran = await source.run(call, answer, ...given);
        if (ran.kind !== 'refused' || ran.again === undefined) {
            return ran;
        }
        try {
            const now = await reviewed(call, view(), source);
            if (now === undefined) {
                return refused(CHANGED);
            }
            const next = await ask(changedOf(now));
            return next === undefined ? refused(CHANGED) : await run(now.call, next, ...given);
        } catch (error) {
            return refused(`${CHANGED} ${error instanceof Error ? error.message : String(error)}`);
        }
    };
    return run;
}
