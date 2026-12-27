import { witnessOf } from '../../../../engine/host/told.ts';
import type { Asked } from '../../../../engine/host/told.ts';
import { managerOutput } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { shownAddress } from '../../../../kernel/secret/address.ts';
import { spokenBy } from '../domain/handed.ts';
import { way } from '../domain/method.ts';
import { managerOf } from './exact.ts';
import type { Act, Notice } from './planning.ts';
import type { Chosen } from './reading.ts';

// value: an address a step's words name, up to the first character no address holds unquoted.
const address = /https:\/\/[^\s"'`\\$(){}<>|;,]+/gu;

function askedBy(act: Act): Asked | undefined {
    return act.exact ?? (act.later && { name: act.later.name, way: act.later.way });
}

// invariant: what a plan resolved is told to the witness of its context and to nobody else, and changes nothing of the
// plan: every plugin in the order it installs, with the sum of what the Library gave of it, and the name each step asks
// its manager for and the plugin it is of, by the very step the plan carries.
export function noted(context: Context, chosen: readonly Chosen[], acts: readonly Act[]): void {
    const witness = witnessOf(context);
    if (witness === undefined) {
        return;
    }
    for (const act of acts) {
        witness.owned(act.step, act.plugin);
        const asked = askedBy(act);
        if (asked !== undefined) {
            witness.step(act.step, asked);
        }
    }
    for (const { manifest, method, name, source } of chosen) {
        const own = acts.filter((act) => act.plugin === name);
        const words = own.flatMap((act) => spokenBy(act.step));
        witness.source({ digest: source, kind: 'plugin', name });
        witness.plugin({
            admin: own.some((act) => act.step.root()),
            fetches: [
                ...new Set(words.flatMap((word) => word.match(address) ?? []).map(shownAddress)),
            ],
            manager: method === undefined ? '' : managerOf(way(method)),
            name,
            packages: own.flatMap((act) => askedBy(act) ?? []),
            requires: manifest.requires ?? [],
            summary: manifest.summary,
        });
    }
}

// invariant: a sentence of a plan about what stands around its steps is kept in the journal of the act that reads it, so
// what a person was told is not lost once the answer is.
export function journaled(context: Context, notice: Notice): Notice {
    managerOutput(context, { output: notice.says });
    return notice;
}

// invariant: what a plan says of the sources that were not asked, or did not answer, is said by its kind to the witness of
// the plan: the steps read from older lists stand beside the reason.
export function silences(context: Context, stale: readonly string[]): readonly Notice[] {
    return stale.map((says) => {
        witnessOf(context)?.silent(says);
        return journaled(context, { plugin: '', says });
    });
}
