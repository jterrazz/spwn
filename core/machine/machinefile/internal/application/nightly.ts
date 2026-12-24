import { historyOf, remember } from '../../../../extension/bind.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { night as nightDocument, nights } from '../../contract/documents.ts';
import type { Applied, Followed, Night, Notice, Plan } from '../../contract/documents.ts';
import {
    nightCut,
    nightEnded,
    nightRefused,
    nightUnpinned,
    nightWaits,
} from '../../contract/modes.ts';
import { lastFollowed } from './history.ts';
import { due, rfc3339 } from './night.ts';
import {
    adminLeft,
    cutLeft,
    grantedLeft,
    isGranted,
    stoppedLeft,
    unpinnedLeft,
    updateFailed,
    waitsLeft,
} from './reasons.ts';
import type { Tell } from './reasons.ts';
import type { Word } from './sharing.ts';

// value: what is asked again right before the night acts, which throws once a person changed what the machine follows.
export type Same = () => Promise<void>;

// value: the same question as an act of the night carries it beside its input; a person's act carries none.
export type Once = { readonly same?: Same };

export type Hour = (last: Followed) => Promise<string>;

// value: the acts of a night on one file: the update, which answers whether the whole chain is shared at verified commits;
// what a person said of the night applying it, and that word given for a follow from before it was kept; plan and apply.
export type Nights = {
    readonly hour: Hour;
    readonly update: (
        file: string,
        same: Same,
        leave: (notices: readonly Notice[]) => void,
    ) => Promise<boolean>;
    readonly word: (file: string) => Promise<Word>;
    readonly allow: (file: string) => Promise<void>;
    readonly plan: (file: string) => Promise<Plan>;
    readonly apply: (file: string, same: Same, seen: string) => Promise<Applied>;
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
        if (now.file !== came.file || (await hourOf(now)) !== came.hour) {
            throw nightEnded.of(machine.name());
        }
    };
}

// value: how a night ended for the journal, on the refusal that says a person has a word to give.
type Ended = { readonly ended: unknown };
type Work = { readonly came: Coming; readonly left: Notice[]; readonly nightsOf: Nights };

// invariant: an association from before the word was kept was already the word for the whole file, so its first night
// gives it for the sources the file has then, and says so once: the notice is kept before the word, since a night cut
// between the two gives it again, and one cut after it still has it to say. A word that was not given is not said.
async function granted(context: Context, machine: Machine, work: Work): Promise<void> {
    const { left, nightsOf } = work;
    const { file, tries, written } = work.came;
    if (!left.some(isGranted)) {
        left.push(grantedLeft(machine, file, (await nightsOf.hour({ file })) !== ''));
    }
    await remember(context, machine, nights, { ...written, begun: tries, left });
    try {
        await nightsOf.allow(file);
    } catch (error) {
        if ((await nightsOf.word(file)) === 'older') {
            left.splice(left.findIndex(isGranted), 1);
        }
        throw error;
    }
}

// value: what a night left once its update ran, and how the journal says it, none when nothing is to be said.
async function applied(
    context: Context,
    machine: Machine,
    work: Work,
    given: { readonly same: Same; readonly shared: boolean },
): Promise<Ended | undefined> {
    const { left, nightsOf } = work;
    const { file } = work.came;
    const { same, shared } = given;
    await same();
    const word = shared ? await nightsOf.word(file) : 'allowed';
    if (typeof word !== 'string') {
        left.push(unpinnedLeft(machine, file, word.why));
        return { ended: nightUnpinned.of(`${file} on ${machine.name()}`) };
    }
    if (word === 'older') {
        await granted(context, machine, work);
    }
    const plan = await nightsOf.plan(file);
    await same();
    if (plan.steps.length === 0) {
        return undefined;
    }
    if (!shared) {
        left.push(waitsLeft(machine, plan));
        return { ended: nightWaits.of(`${file} on ${machine.name()}`) };
    }
    const admin = plan.steps.filter((step) => step.root === true);
    if (admin.length > 0) {
        left.push(...admin.map(adminLeft));
        throw nightRefused.of(`${plan.file} on ${machine.name()}`);
    }
    const { notices = [] } = await nightsOf.apply(file, same, plan.digest);
    left.push(...notices);
    return undefined;
}

// invariant: a night a person ended by changing what the machine follows left them nothing to do.
function byPerson(error: unknown): boolean {
    return held(error)?.mode.code === nightEnded.code;
}

async function worked(context: Context, machine: Machine, work: Work): Promise<Ended | undefined> {
    const { came, left, nightsOf } = work;
    const same = unchanged(context, machine, came, nightsOf.hour);
    let shared: boolean;
    try {
        shared = await nightsOf.update(came.file, same, (notices) => {
            left.push(...notices.filter((one) => !left.some((each) => each.says === one.says)));
        });
    } catch (error) {
        if (!byPerson(error)) {
            left.push(updateFailed(machine, error));
        }
        throw error;
    }
    if (context.signal.aborted) {
        return undefined;
    }
    try {
        return await applied(context, machine, work, { same, shared });
    } catch (error) {
        if (!byPerson(error) && held(error)?.mode.code !== nightRefused.code) {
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
    const cut = came.kept?.begun !== undefined;
    const left: Notice[] = cut ? before.filter(isGranted) : [];
    let told: Ended | undefined;
    try {
        const said = await worked(context, machine, { came, left, nightsOf });
        told = repeated(left, before) ? undefined : said;
    } catch (error) {
        told = { ended: error };
        throw error;
    } finally {
        if (!context.signal.aborted) {
            const kept = byPerson(told?.ended) ? left.filter((one) => one.key !== '') : left;
            await ended(context, machine, came.written, kept);
            for (const { says } of left.filter(isGranted)) {
                await nightsOf.tell(context, machine, undefined, says);
            }
            if (told !== undefined) {
                await nightsOf.tell(context, machine, told.ended);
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
