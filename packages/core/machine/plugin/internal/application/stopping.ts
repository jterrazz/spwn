import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held as failureOf } from '../../../../kernel/failure/failure.ts';
import type { Install } from '../../contract/documents.ts';
import { rootUnsupervised, stepFailed } from '../../contract/modes.ts';
import { besides, without } from './elsewhere.ts';
import { inventoryOf } from './held.ts';
import type { Act } from './planning.ts';
import type { Handed } from './reading.ts';
import type { Carried } from './running.ts';
import { save } from './settling.ts';

// value: the copy a move brings, by its manager.
type Copy = { readonly names: readonly string[]; readonly way: string };

type At = { readonly handed: Handed; readonly machine: Machine };

// value: the names of a list a manager holds now, none said when it cannot be asked.
async function standingOf(
    context: Context,
    machine: Machine,
    by: string,
    asked: readonly string[],
): Promise<readonly string[] | undefined> {
    const inventory = await inventoryOf(context, machine, by).catch(() => undefined);
    if (inventory === undefined) {
        return undefined;
    }
    const { installed } = inventory;
    return asked.filter(installed);
}

function besideOf(by: string, missing: readonly string[], brought: readonly string[] | undefined) {
    if (brought === undefined) {
        return `, and ${missing.join(', ')} by ${by} may have been installed beside it`;
    }
    return brought.length === 0
        ? ''
        : `, and ${brought.join(', ')} by ${by} was installed beside it`;
}

// invariant: a move that fails says what stands now: the copy the person had, and what the move brought beside it. The
// old record keeps what was brought, with the receipt when one was read, so the next move knows whose copy it finds.
export async function stopped(
    context: Context,
    at: At,
    given: { readonly by: string; readonly missing: readonly string[]; readonly old: Install },
    { error, row }: { readonly error: unknown; readonly row: Install | undefined },
): Promise<unknown> {
    const { by, missing, old } = given;
    if (failureOf(error)?.mode.code === rootUnsupervised.code || missing.length === 0) {
        return missing.length === 0 ? untouched(old, '', error) : error;
    }
    const brought = await standingOf(context, at.machine, by, missing);
    if (brought !== undefined) {
        const receipts = (row?.receipts ?? []).filter((one) => brought.includes(one.name));
        const kept =
            brought.length === 0 ? old : besides(old, { names: brought, receipts, way: by });
        await save(context, at.handed, kept).catch(() => undefined);
    }
    return untouched(old, besideOf(by, missing, brought), error);
}

function untouched(old: Install, beside: string, error: unknown): unknown {
    const mode = failureOf(error)?.mode ?? stepFailed;
    if (beside === '' && mode.code !== stepFailed.code) {
        return error;
    }
    return mode.because(
        `${old.plugin}: the copy installed by ${old.way} is untouched${beside}`,
        error,
    );
}

// value: what stands once the removal of an old copy stopped: whether the new copy is gone, and which old names remain.
type After = { readonly gone: readonly string[]; readonly left: readonly string[] | undefined };

function leftOver(old: Install, by: string, left: readonly string[] | undefined): string {
    const copy = `${old.plugin}: installed by ${by}, and its copy by ${old.way}`;
    return left === undefined ? `${copy} may still be there` : `${copy} is still there`;
}

// value: the names the removals of a list take.
export function namesOf(acts: readonly Act[]): readonly string[] {
    return acts.flatMap((act) => [...(act.taking?.names ?? [])]);
}

async function afterwards(
    context: Context,
    machine: Machine,
    given: { readonly instead: Copy; readonly old: Install; readonly taken: readonly string[] },
): Promise<After> {
    const { instead, old, taken } = given;
    const stands = await standingOf(context, machine, instead.way, instead.names);
    return {
        gone: instead.names.filter((name) => stands?.includes(name) === false),
        left: await standingOf(context, machine, old.way, taken),
    };
}

// invariant: a removal that stopped is judged by what stands. With no new copy the old record takes its place back;
// with no old copy the move did what was asked; anything else is a failure that names the copy left.
export async function unfinished(
    context: Context,
    at: At,
    given: {
        readonly acts: readonly Act[];
        readonly instead: Copy;
        readonly old: Install;
    },
    { carried, error }: { readonly carried: Carried | undefined; readonly error: unknown },
): Promise<string> {
    const { acts, instead, old } = given;
    const ran = carried?.changed.steps.length ?? 0;
    // invariant: a guard killed is read no further, and a failure after the last step is not about a copy.
    if (carried?.unsupervised === true || ran === acts.length) {
        throw error;
    }
    const by = instead.way;
    const taken = namesOf(acts);
    const rest = namesOf(acts.slice(ran));
    const { gone, left } = await afterwards(context, at.machine, { instead, old, taken });
    if (gone.length > 0 && left?.length === taken.length) {
        await save(context, at.handed, without(old, by, new Set(gone)));
        throw stepFailed.because(
            `${old.plugin}: the copy installed by ${old.way} is untouched, because ${gone.join(', ')} by ${by} was removed meanwhile`,
            error,
        );
    }
    if (gone.length > 0 || left?.length !== 0) {
        throw stepFailed.because(leftOver(old, by, left), error);
    }
    return `${old.plugin}: ${rest.join(', ')} by ${old.way} was already gone`;
}
