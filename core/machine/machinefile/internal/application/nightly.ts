import { historyOf, remember } from '../../../../extension/bind.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { night as nightDocument, nights } from '../../contract/documents.ts';
import type { Plan } from '../../contract/documents.ts';
import { nightRefused } from '../../contract/modes.ts';
import { lastFollowed } from './history.ts';
import { due, rfc3339 } from './night.ts';

// value: what a night is handed by the brick: the hour of the machine's night, read in one place from the file it
// follows; the update of that file, user scope alone; its plan; and the apply of the plan of a digest.
export type Nights = {
    readonly hour: (last: { readonly file: string; readonly nightly?: string }) => Promise<string>;
    readonly update: (file: string) => Promise<void>;
    readonly plan: () => Promise<Plan>;
    readonly apply: (seen: string) => Promise<void>;
};

// invariant: the nightly update runs at a beat of the engine, so only while the engine runs: no program of its own
// wakes for it. A machine that follows a file with an hour takes each night once (`due`), the night written before
// anything runs, so a night that fails is not run again. It first updates what Spwn installed, user scope alone
// (ADR-027), then runs the plan of the followed file, as a plan answers it then, with no word whatever its beat was
// given (the job withholds it), and takes nothing back; a plan or an update with an admin step runs nothing at night,
// since nobody is there to give the rights.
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
    const { night: came, seen, taken } = due(hour, kept.at(-1), at);
    if (seen) {
        await remember(context, machine, nights, { hour, at: rfc3339(came) });
    }
    if (!taken) {
        return;
    }
    await nightsOf.update(last.file);
    const plan = await nightsOf.plan();
    if (plan.steps.length === 0) {
        return;
    }
    if (plan.steps.some((step) => step.root === true)) {
        throw nightRefused.of(`${plan.file} on ${machine.name()}`);
    }
    await nightsOf.apply(plan.digest);
}
