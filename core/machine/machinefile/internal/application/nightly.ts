import { historyOf, remember } from '../../../../extension/bind.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { night as nightDocument, nights } from '../../contract/documents.ts';
import type { Followed, Night, Notice, Plan } from '../../contract/documents.ts';
import {
    followsAnother,
    followsNone,
    nightCut,
    nightRefused,
    nightUnpinned,
    nightWaits,
    planChanged,
} from '../../contract/modes.ts';
import { lastFollowed } from './history.ts';
import { due, rfc3339 } from './night.ts';
import {
    adminLeft,
    cutLeft,
    stoppedLeft,
    unpinnedLeft,
    updateFailed,
    waitsLeft,
} from './reasons.ts';
import type { Tell } from './reasons.ts';

// value: what is asked again right before the night acts, which throws once a person changed what the machine follows.
export type Same = () => Promise<void>;

// value: the same question as an act of the night carries it beside its input; a person's act carries none.
export type Once = { readonly same?: Same };

export type Hour = (last: Followed) => Promise<string>;

// value: the acts of a night on one file: the update, which answers whether the whole chain is shared at verified
// commits; whether a person allowed the night to apply that chain; the plan, and its apply.
export type Nights = {
    readonly hour: Hour;
    readonly update: (
        file: string,
        same: Same,
        leave: (notices: readonly Notice[]) => void,
    ) => Promise<boolean>;
    readonly allowed: (file: string) => Promise<boolean>;
    readonly plan: (file: string) => Promise<Plan>;
    readonly apply: (file: string, same: Same, seen: string) => Promise<void>;
    readonly tell: Tell;
};

type Coming = {
    readonly file: string;
    readonly hour: string;
    readonly kept: Night | undefined;
    readonly seen: boolean;
    readonly tries: number;
    readonly written: Night;
};

// value: the night a beat has something to do for: one to take, one to note as passed, or one cut that is never
// finished; none otherwise.
export async function coming(
    context: Context,
    machine: Machine,
    at: Date,
    hourOf: Hour,
): Promise<Coming | undefined> {
    const last = await lastFollowed(context, machine);
    const hour = last.file === '' ? '' : await hourOf(last);
    if (hour === '') {
        return undefined;
    }
    const history = await historyOf(nightDocument, context, machine, nights);
    const kept = history.at(-1);
    const { night: came, seen, tries } = due(hour, kept, at);
    if (tries === 0 && !seen && kept?.begun === undefined) {
        return undefined;
    }
    const written = { hour, at: seen || kept === undefined ? rfc3339(came) : kept.at };
    return { file: last.file, hour, kept, seen, tries, written };
}

function leaving(left: readonly Notice[]): Pick<Night, 'left'> {
    return left.length === 0 ? {} : { left };
}

// invariant: what the machine follows is read again right before each act of the night: a file unfollowed or another
// followed, an hour changed or turned off, or a machine made again under the name, whose histories start empty, stops
// the night there. A plan that has begun its steps runs them.
function unchanged(context: Context, machine: Machine, came: Coming, hourOf: Hour): Same {
    return async () => {
        const now = await lastFollowed(context, machine);
        if (now.file === '') {
            throw followsNone.of(machine.name());
        }
        if (now.file !== came.file) {
            throw followsAnother.of(now.file);
        }
        if ((await hourOf(now)) !== came.hour) {
            throw planChanged.of(came.file);
        }
    };
}

// value: what a night left once its update ran, and the refusal it is told by when a person has a word to give.
async function applied(
    machine: Machine,
    file: string,
    nightsOf: Nights,
    given: { readonly left: Notice[]; readonly same: Same; readonly shared: boolean },
): Promise<Error | undefined> {
    const { left, same, shared } = given;
    await same();
    if (shared && !(await nightsOf.allowed(file))) {
        left.push(unpinnedLeft(machine, file));
        return nightUnpinned.of(`${file} on ${machine.name()}`);
    }
    const plan = await nightsOf.plan(file);
    await same();
    if (plan.steps.length === 0) {
        return undefined;
    }
    if (!shared) {
        left.push(waitsLeft(machine, plan));
        return nightWaits.of(`${file} on ${machine.name()}`);
    }
    const admin = plan.steps.filter((step) => step.root === true);
    if (admin.length > 0) {
        left.push(...admin.map(adminLeft));
        throw nightRefused.of(`${plan.file} on ${machine.name()}`);
    }
    await nightsOf.apply(file, same, plan.digest);
    return undefined;
}

async function worked(
    context: Context,
    machine: Machine,
    given: { readonly came: Coming; readonly left: Notice[]; readonly nightsOf: Nights },
): Promise<Error | undefined> {
    const { came, left, nightsOf } = given;
    const same = unchanged(context, machine, came, nightsOf.hour);
    let shared: boolean;
    try {
        shared = await nightsOf.update(came.file, same, (notices) => {
            left.push(...notices);
        });
    } catch (error) {
        left.push(updateFailed(error));
        throw error;
    }
    if (context.signal.aborted) {
        return undefined;
    }
    try {
        return await applied(machine, came.file, nightsOf, { left, same, shared });
    } catch (error) {
        if (held(error)?.mode.code !== nightRefused.code) {
            left.push(stoppedLeft(machine, error));
        }
        throw error;
    }
}

// invariant: a night that was begun is ended on the record it began, and never on one that is no longer there: a
// machine deleted meanwhile keeps no trace of it.
async function ended(
    context: Context,
    machine: Machine,
    written: Night,
    left: readonly Notice[],
): Promise<void> {
    const history = await historyOf(nightDocument, context, machine, nights);
    const last = history.at(-1);
    if (last?.begun !== undefined && last.at === written.at) {
        await remember(context, machine, nights, { ...written, ...leaving(left) });
    }
}

// value: a night noted as it is taken, over what the one before it left, a cut one said in the journal, and in what is
// left once it is never tried again.
async function noted(
    context: Context,
    machine: Machine,
    came: Coming,
    tell: Tell,
): Promise<readonly Notice[]> {
    const { kept, tries, written } = came;
    const cut = kept?.begun !== undefined;
    const before = [...(kept?.left ?? []), ...(cut && tries !== 2 ? [cutLeft(machine)] : [])];
    await remember(context, machine, nights, {
        ...written,
        ...(tries === 0 ? {} : { begun: tries }),
        ...leaving(before),
    });
    if (cut) {
        await tell(context, machine, nightCut.of(machine.name()));
    }
    return before;
}

// value: whether what waits for a person was already said, word for word, by the night before.
function repeated(left: readonly Notice[], before: readonly Notice[]): boolean {
    return left
        .filter((one) => one.key === '')
        .every((one) => before.some((last) => last.says === one.says));
}

// invariant: the machine is held from the schedule read through the final record. Only a chain shared at verified
// commits during this beat, which a person allowed, may apply. Whatever ends a night short of its work leaves its reason
// for the listing first, then a line of the journal; a reason that waits for a person is a line the first night alone.
export async function night(
    context: Context,
    machine: Machine,
    at: Date,
    nightsOf: Nights,
): Promise<void> {
    const came = await coming(context, machine, at, nightsOf.hour);
    if (came === undefined) {
        return;
    }
    const before = await noted(context, machine, came, nightsOf.tell);
    if (came.tries === 0) {
        return;
    }
    const left: Notice[] = [];
    let told: unknown;
    try {
        const waits = await worked(context, machine, { came, left, nightsOf });
        told = repeated(left, before) ? undefined : waits;
    } catch (error) {
        told = error;
        throw error;
    } finally {
        if (!context.signal.aborted) {
            await ended(context, machine, came.written, left);
            if (told !== undefined) {
                await nightsOf.tell(context, machine, told);
            }
        }
    }
}

// value: what a listing says of a machine's night: its hour, none when it has none, and what the last night left for a
// person, by its key, none when it left nothing or no night ended.
export async function nightOf(
    context: Context,
    machine: Machine,
    nightly: string,
): Promise<{ readonly nightly?: string; readonly left?: Notice[] }> {
    const kept = await historyOf(nightDocument, context, machine, nights);
    const latest = kept.at(-1);
    const left = [...(latest?.left ?? [])];
    if (latest?.begun !== undefined) {
        const says =
            latest.begun === 1
                ? 'Nightly work has not finished. An interrupted attempt can retry once.'
                : 'The second attempt has not finished. Review pending changes by day.';
        left.push({ key: '', says });
    }
    return {
        ...(nightly === '' ? {} : { nightly }),
        ...(left.length === 0 ? {} : { left }),
    };
}
