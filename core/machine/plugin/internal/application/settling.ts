import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Changed, Install } from '../../contract/documents.ts';
import { recordUnwritten, stepFailed } from '../../contract/modes.ts';
import { transition } from '../domain/record.ts';
import type { Inventory } from '../domain/record.ts';
import type { Attempt } from './beginning.ts';
import type { Exact } from './exact.ts';
import { heldOf, inventories } from './held.ts';
import type { Act, Planned } from './planning.ts';
import { errorOf } from './reading.ts';
import type { Handed } from './reading.ts';
import { finished } from './running.ts';
import type { Carried } from './running.ts';
import { publish } from './starting.ts';

// value: the version each name of each plugin was read at once its step ran: the version a step that ran to its end
// asked its manager for, a deferred one at the version its manager answered at the carry, the last of a name kept.
export type Ran = readonly { readonly plugin: string; readonly exact?: Exact | undefined }[];

function ranAt(ran: Ran, plugin: string): ReadonlyMap<string, string> {
    const at = new Map<string, string>();
    for (const act of ran) {
        if (act.plugin === plugin && act.exact !== undefined) {
            at.set(act.exact.name, act.exact.version);
        }
    }
    return at;
}

// invariant: a record's versions are those read after its steps ran, for the names the machine holds then: a name a
// step of this carry asked is at the version it ran at, another keeps the version its record held, and a name the
// machine no longer holds keeps none.
function versionsOf(
    record: Install,
    ran: Ran,
    held: (name: string) => boolean,
): readonly { readonly name: string; readonly version: string }[] {
    const now = ranAt(ran, record.plugin);
    const before = new Map((record.versions ?? []).map((one) => [one.name, one.version]));
    return record.names.filter(held).flatMap((name) => {
        const version = now.get(name) ?? before.get(name);
        return version === undefined ? [] : [{ name, version }];
    });
}

type Settling = Pick<Planned, 'acts' | 'records'> & { readonly carried: Carried };

function packages(acts: readonly Act[], plugin: string): readonly string[] {
    return acts.flatMap((act) => (act.plugin === plugin && act.exact ? [act.exact.name] : []));
}

function evidence({ record: { plugin }, required, taking }: Attempt, carried: Carried) {
    return taking === undefined
        ? {
              kind: 'finish' as const,
              required,
              started: packages(carried.started, plugin),
              succeeded: packages(carried.ran, plugin),
              interrupted: carried.unsupervised,
          }
        : {
              kind: 'remove' as const,
              released: carried.failed === undefined ? taking : [],
          };
}

function result(attempt: Attempt, given: Settling, inventory: Inventory | undefined) {
    const { record, taking } = attempt;
    const { plugin, machine, source, way } = record;
    const { carried } = given;
    if (way === 'script') {
        const complete = finished(given.acts, carried.changed)(plugin);
        const next = { machine, plugin, source, way, names: record.names, added: [] };
        return { next: taking ? undefined : complete ? next : record, missing: [] };
    }
    const event = evidence(attempt, carried);
    const next = transition(record, inventory, event);
    const forget =
        taking === undefined
            ? next.record.names.length === 0
            : carried.failed === undefined
              ? next.removable.length === 0
              : next.record.added.length === 0;
    const versions =
        inventory === undefined
            ? record.versions
            : versionsOf(record, carried.ran, inventory.installed);
    return {
        missing: next.missing,
        next: forget
            ? undefined
            : {
                  machine,
                  source,
                  way,
                  ...next.record,
                  ...((versions?.length ?? 0) > 0 ? { versions } : {}),
              },
    };
}

function skip(attempt: Attempt, state: ReturnType<typeof result> | undefined): boolean {
    if (attempt.checking === true) {
        return (state?.missing.length ?? 0) === 0;
    }
    return state === undefined && (attempt.taking !== undefined || attempt.record.way === 'script');
}

// invariant: read every inventory before publishing any result. A failed
// publication is retried with the same evidence, never a later observation.
async function reconcile(
    context: Context,
    handed: Handed,
    machine: Machine,
    given: Settling,
): Promise<void> {
    const { carried, records } = given;
    const snapshot = inventories(context, machine);
    let failure: Error | undefined;
    const states = [];
    try {
        if (!carried.unsupervised) {
            for (const attempt of records) {
                const inventory = await snapshot(attempt.record.way);
                states.push(result(attempt, given, inventory));
            }
        }
    } catch (error) {
        states.length = 0;
        failure = errorOf(error);
    }
    for (const [index, attempt] of records.entries()) {
        const state = states[index];
        if (skip(attempt, state)) {
            continue;
        }
        const { next, missing } = state ?? result(attempt, given, undefined);
        const save = async () => {
            await publish(context, handed, attempt.record, next);
        };
        try {
            await save();
        } catch (error) {
            failure ??= errorOf(error);
            await save().catch(() => undefined);
        }
        if (missing.length > 0) {
            failure ??= stepFailed.of(
                `${attempt.record.plugin}: incomplete install of ${missing.join(', ')}`,
            );
        }
    }
    if (failure !== undefined) {
        throw failure;
    }
}

// invariant: an update keeps every record as it is but for its versions: once its manager ran, however it ended, each
// record it planned a step for is read against the machine again and written with the version each name it holds was
// updated to, a name no longer held with none (`versionsOf`); a guard of an admin step killed reads nothing of the
// machine and writes nothing.
export async function reversioned(
    context: Context,
    handed: Handed,
    machine: Machine,
    given: { readonly records: readonly Install[]; readonly ran: Ran },
): Promise<void> {
    for (const record of given.records) {
        if (record.way !== 'script') {
            let held: (name: string) => boolean;
            try {
                held = await heldOf(context, machine, record.way);
            } catch (error) {
                throw recordUnwritten.because(record.plugin, error);
            }
            const versions = versionsOf(record, given.ran, held);
            await publish(context, handed, record, { ...record, versions });
        }
    }
}

export async function settled(
    context: Context,
    handed: Handed,
    machine: Machine,
    given: Settling,
): Promise<Changed> {
    const { carried } = given;
    try {
        await reconcile(context, handed, machine, given);
    } catch (error) {
        throw carried.failed ?? error;
    }
    if (carried.failed !== undefined) {
        throw carried.failed;
    }
    return carried.changed;
}
