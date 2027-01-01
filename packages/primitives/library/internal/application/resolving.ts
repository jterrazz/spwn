import type { Context } from '@spwn/core/kernel/confirmation/context';

import { textUnplanned } from '../../contract/making.ts';
import { composed } from '../domain/composed.ts';
import { shown } from '../domain/hidden.ts';
import { references, withoutNames } from '../domain/layout.ts';
import { named, resolved } from '../domain/name.ts';
import type { Sources, Verdict } from './gateway/gateways.ts';
import { placed } from './placing.ts';
import { proposing } from './reading.ts';
import { reaches } from './validate.ts';
import { verdictOf } from './weighing.ts';
import type { Writing } from './writing.ts';

// value: what a text comes to: what it says to a person, and all that was resolved to say it, which its digest holds.
export type Meaning = { readonly holds: unknown; readonly says: readonly string[] };

const machinefile = 'machinefile';

// value: the names the text gives that nothing here holds, each with why.
async function missingFrom(
    sources: Sources,
    context: Context,
    { data, name, place }: Writing,
): Promise<ReadonlyMap<string, string>> {
    const given = { from: name.source, own: place.tree() };
    const missing = new Map<string, string>();
    for (const reference of references(data)) {
        const says = await reaches(sources, context, { ...given, reference });
        if (says !== '') {
            missing.set(reference, says);
        }
    }
    return missing;
}

function wholeOf(written: string, from: string): string {
    try {
        return resolved(named(written), from).toString();
    } catch {
        return written;
    }
}

// value: why no machine could be planned from a text, its names nothing here holds set apart; none when one could.
// invariant: a plan stops at the first thing it refuses, so a text refused for such a name alone is judged again without
// them, and a fault they hid is said.
async function wrongIn(
    sources: Sources,
    context: Context,
    writing: Writing,
    read: { readonly gone: ReadonlySet<string>; readonly verdict: Verdict },
): Promise<string | undefined> {
    const { data, entry, name } = writing;
    const { gone, verdict } = read;
    const [refused] = verdict.refused;
    if (refused === undefined) {
        return undefined;
    }
    const whole = new Set([...gone].map((one) => wholeOf(one, name.source)));
    if (verdict.absent === undefined || !whole.has(wholeOf(verdict.absent, name.source))) {
        return refused;
    }
    const proposed = proposing(context, name, withoutNames(data, gone), entry);
    const again = await verdictOf(sources, proposed, name.toString());
    return again.refused[0];
}

const ordered = ([left]: readonly [string, unknown], [right]: readonly [string, unknown]): number =>
    left < right ? -1 : 1;

// invariant: a text that names a file nothing here holds may be written, and its plan says that name; any other reason
// no machine can be planned from it refuses it.
export async function meaningOf(
    sources: Sources,
    context: Context,
    writing: Writing & { readonly written: string },
): Promise<Meaning> {
    const { data, entry, written } = writing;
    const name = writing.name.toString();
    const missing = await missingFrom(sources, context, writing);
    const gone = [...missing.values()].map((says) => shown(`Not found: it ${says}`));
    if (entry.kind.word !== machinefile) {
        return { holds: [], says: gone };
    }
    const proposed = proposing(context, writing.name, data, entry);
    const verdict = await verdictOf(sources, proposed, name);
    const wrong = await wrongIn(sources, context, writing, {
        gone: new Set(missing.keys()),
        verdict,
    });
    if (wrong !== undefined) {
        throw textUnplanned.of(`${name}: ${shown(placed(written, wrong))}`);
    }
    const { given, unread = 'its base cannot be read' } = verdict;
    const parts = await verdict.parts?.();
    if (given === undefined || parts === undefined) {
        return { holds: [], says: [shown(`What it comes to cannot be known: ${unread}`), ...gone] };
    }
    return {
        holds: [parts, [...given].toSorted(ordered)],
        says: [...composed(name, parts, given).map(shown), ...gone],
    };
}
