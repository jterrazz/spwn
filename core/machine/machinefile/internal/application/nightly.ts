import { historyOf, remember } from '../../../../extension/bind.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { echoed } from '../../../../kernel/failure/failure.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import { night as nightDocument, nights } from '../../contract/documents.ts';
import type { Night, Notice, Plan } from '../../contract/documents.ts';
import { nightRefused } from '../../contract/modes.ts';
import { lastFollowed } from './history.ts';
import { due, rfc3339 } from './night.ts';

// value: what a night is handed by the brick: the hold of its machine, which answers false while an apply or an
// update of the day acts on it; the hour of the machine's night, read in one place from the file it
// follows; the update of that file, user scope alone, which leaves what it leaves for a person before it moves
// anything; its plan; and the apply of the plan of a digest.
export type Nights = {
    readonly hold: (act: () => Promise<void>) => Promise<boolean>;
    readonly hour: (last: { readonly file: string; readonly nightly?: string }) => Promise<string>;
    readonly update: (file: string, leave: (notices: readonly Notice[]) => void) => Promise<void>;
    readonly plan: () => Promise<Plan>;
    readonly apply: (seen: string) => Promise<void>;
};

// value: the sentence the night leaves for an admin step of the plan it does not run.
function adminLeft(step: Plan['steps'][number]): Notice {
    return {
        key: step.key,
        says: `${step.does}: an admin step, which the night never takes; it is behind, and needs you by day`,
    };
}

// invariant: the sentence the night leaves for an update whose read failed, under the key of no owner, says the
// failure as a failure is said, its code then its words, screened and cut to `echo` characters, a failure no
// declaration names said as `failure.unexpected`; and that the night still ran the plan of the file.
export function updateFailed(error: unknown): Notice {
    const failure = from(error);
    const words = [failure.subject, failure.said()].filter((one) => one !== '').join(': ');
    const why = words === '' ? failure.mode.code : `${failure.mode.code}: ${echoed(words)}`;
    return {
        key: '',
        says: `the night's update failed, and the night still ran the plan of the file: ${why}; run \`spwn machinefile update\` by day to see it again`,
    };
}

// invariant: the nightly update runs at a beat of the engine, so only while the engine runs: no program of its own
// wakes for it. A machine that follows a file with an hour takes each night once (`due`): the night is written begun
// before anything runs, and ended once it ran to its end, a failure or a refusal included; a night cut before its end
// (its context aborted, the beat told it) stays begun, and is taken again once, at the next beat of the same night,
// never twice. It first updates what Spwn installed, user scope alone (ADR-027), then runs the plan of the followed
// file, as a plan answers it then, with no word whatever its beat was given (the job withholds it), and takes nothing
// back; a night due while an apply or an update of the day holds the machine is not taken, and waits for a later beat,
// since one apply runs at a time per machine. A plan or an update with an admin step runs nothing at night, since nobody is there to give the rights. What
// the night leaves for a person, the notices of the update, the failure of an update it could not read, after which
// the plan still runs, and each admin step of a plan it refused, is written on the night as it ends, for the morning's
// listing to say.
export async function night(
    context: Context,
    machine: Machine,
    at: Date,
    nightsOf: Nights,
): Promise<void> {
    const last = await lastFollowed(context, machine);
    const hour = last.file === '' ? '' : await nightsOf.hour(last);
    if (hour === '') {
        return;
    }
    const kept = await historyOf(nightDocument, context, machine, nights);
    const { night: came, seen, tries } = due(hour, kept.at(-1), at);
    const written: Night = { hour, at: rfc3339(came) };
    if (tries === 0) {
        if (seen) {
            await remember(context, machine, nights, written);
        }
        return;
    }
    await nightsOf.hold(async () => {
        await remember(context, machine, nights, { ...written, begun: tries });
        await carried(context, machine, { last: last.file, nightsOf, written });
    });
}

// value: one night taken, from its update to its end, written as it ends unless it was cut.
async function carried(
    context: Context,
    machine: Machine,
    given: { readonly last: string; readonly nightsOf: Nights; readonly written: Night },
): Promise<void> {
    const { nightsOf, written } = given;
    const left: Notice[] = [];
    try {
        await nightsOf.update(given.last, (notices) => {
            left.push(...notices);
        });
        const plan = await nightsOf.plan();
        const admin = plan.steps.filter((step) => step.root === true);
        left.push(...admin.map(adminLeft));
        if (plan.steps.length === 0) {
            return;
        }
        if (admin.length > 0) {
            throw nightRefused.of(`${plan.file} on ${machine.name()}`);
        }
        await nightsOf.apply(plan.digest);
    } finally {
        if (!context.signal.aborted) {
            await remember(context, machine, nights, {
                ...written,
                ...(left.length === 0 ? {} : { left }),
            });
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
