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

export type Nights = {
    readonly hour: (last: { readonly file: string; readonly nightly?: string }) => Promise<string>;
    readonly update: (
        file: string,
        leave: (notices: readonly Notice[]) => void,
    ) => Promise<boolean>;
    readonly plan: (file: string) => Promise<Plan>;
    readonly apply: (file: string, seen: string) => Promise<void>;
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
// declaration names said as `failure.unexpected`; the plan waits for review.
function updateFailed(error: unknown): Notice {
    const failure = from(error);
    const words = [failure.subject, failure.said()].filter((one) => one !== '').join(': ');
    const why = words === '' ? failure.mode.code : `${failure.mode.code}: ${echoed(words)}`;
    return {
        key: '',
        says: `the night's update failed, leaving the plan for review: ${why}; run \`spwn machinefile update\` by day to see it again`,
    };
}

// invariant: the machine is held from the schedule read through the final record.
// Only a repository verified both at follow and during this beat may apply.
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
    await remember(context, machine, nights, { ...written, begun: tries });
    const left: Notice[] = [];
    try {
        const shared = await nightsOf
            .update(last.file, (notices) => {
                left.push(...notices);
            })
            .catch((error: unknown) => {
                left.push(updateFailed(error));
                throw error;
            });
        if (!shared || last.repository !== true || context.signal.aborted) {
            return;
        }
        const plan = await nightsOf.plan(last.file);
        const admin = plan.steps.filter((step) => step.root === true);
        left.push(...admin.map(adminLeft));
        if (plan.steps.length === 0) {
            return;
        }
        if (admin.length > 0) {
            throw nightRefused.of(`${plan.file} on ${machine.name()}`);
        }
        await nightsOf.apply(last.file, plan.digest);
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
    const left = kept.at(-1)?.left ?? [];
    return {
        ...(nightly === '' ? {} : { nightly }),
        ...(left.length === 0 ? {} : { left: [...left] }),
    };
}
