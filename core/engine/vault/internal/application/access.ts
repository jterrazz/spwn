import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held, notFound } from '../../../../kernel/failure/failure.ts';
import { isCreation } from '../../../../kernel/record/forgotten.ts';
import { presentedBy } from '../../../device/contract/presented.ts';
import { benchDenied, noPresence, presenceRefused, unknownMachine } from '../../contract/modes.ts';
import { undelivered } from '../../contract/vault.ts';
import type { GrantInput } from '../../contract/vault.ts';
import { grantee } from '../domain/book.ts';
import { accepted, declined } from './gateway/gateway.ts';
import type { Presence } from './gateway/gateway.ts';

// value: what the vault reads the machines of this Mac through: their ids, the creation that lives under an id now,
// and whether the rule for benches keeps a machine from every secret.
export type Machines = {
    readonly creation?: ((context: Context, machine: string) => Promise<string>) | undefined;
    readonly denied?: ((context: Context, machine: string) => Promise<boolean>) | undefined;
    readonly machines?: ((context: Context) => Promise<readonly string[]>) | undefined;
};

type Asking = Machines & { readonly presence: Presence };

// value: the creation that lives under the id of a machine, none while no record of this Mac makes one.
async function standing(
    given: Machines,
    context: Context,
    machine: string,
): Promise<string | undefined> {
    let creation: string | undefined;
    try {
        creation = await given.creation?.(context, machine);
    } catch (error) {
        if (held(error)?.mode.type !== notFound) {
            throw error;
        }
    }
    return creation !== undefined && isCreation(creation) && creation.startsWith(`${machine}@`)
        ? creation
        : undefined;
}

// invariant: a secret reaches a machine that lives on this Mac now and that no rule keeps from it, known by its
// creation: a machine made again under the same id is another one.
export async function living(given: Machines, context: Context, machine: string): Promise<string> {
    let names: readonly string[] | undefined;
    try {
        names = await given.machines?.(context);
    } catch (error) {
        throw unknownMachine.because(machine, error);
    }
    if (names?.includes(machine) !== true) {
        throw unknownMachine.of(machine);
    }
    if ((await given.denied?.(context, machine)) === true) {
        throw benchDenied.of(machine);
    }
    const creation = await standing(given, context, machine);
    if (creation === undefined) {
        throw unknownMachine.of(machine);
    }
    return creation;
}

// value: the ids of the machines a secret is granted to: a grant of a creation that lives no more is none.
export async function grantedNow(
    given: Machines,
    context: Context,
    granted: readonly string[],
): Promise<readonly string[]> {
    const ids: string[] = [];
    for (const creation of granted) {
        const machine = grantee(creation);
        if ((await standing(given, context, machine)) === creation) {
            ids.push(machine);
        }
    }
    return ids;
}

// invariant: the owner is asked at this Mac, every time, and the machine he accepted must still be the one that lives
// there once he answered: one deleted, or made again under the id meanwhile, is given nothing.
export async function approved(
    given: Asking,
    context: Context,
    input: GrantInput,
    creation: string,
): Promise<void> {
    const subject = `${input.secret} to ${input.to}`;
    const answer = await given.presence.ask(
        context,
        `record your approval for ${input.to} to use the secret ${input.secret}; ${undelivered}`,
    );
    if (answer !== accepted || context.signal.aborted) {
        throw answer === declined ? presenceRefused.of(subject) : noPresence.of(subject);
    }
    if ((await living(given, context, input.to)) !== creation) {
        throw noPresence.of(subject);
    }
}

// invariant: the owner is asked at this Mac, never for a caller of the link.
export function askable(context: Context, input: GrantInput): void {
    if (presentedBy(context) !== undefined || context.signal.aborted) {
        throw noPresence.of(`${input.secret} to ${input.to}`);
    }
}
