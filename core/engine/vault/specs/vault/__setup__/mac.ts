import type { Handler } from '../../../../../kernel/call/call.ts';
import { marshal } from '../../../../../kernel/call/json.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Process } from '../../../../../kernel/record/process.ts';
import { compose } from '../../../composition.ts';
import type { Vault } from '../../../composition.ts';
import { unknownMachine } from '../../../contract/modes.ts';
import type { Listing } from '../../../contract/vault.ts';
import { assertListing } from './answers.ts';
import { Field, signIns } from './field.ts';
import { Guests } from './guests.adapter.ts';
import { Keychain } from './keychain.adapter.ts';
import { Presence } from './presence.ts';

const encoder = new TextEncoder();

// value: a token of the shape GitHub issues, made of words no screen withholds alone, so a proof reads it whole
// wherever it leaked.
export const typed = encoder.encode(['ghp_', 'Vau1tS3cr3tN0tPr1nt3dAnywh3r3xyz0123'].join(''));

// value: this Mac's own sign-in to GitHub, which a proof reads with nothing asked.
export const signedIn = encoder.encode(['gho_', 'S1gnedInT0kenOfTh1sMacOnly0123456789'].join(''));

// value: the moment every fake clock of the proofs reads, in UTC.
export const clock = { now: (): Date => new Date(Date.UTC(2026, 10, 30, 6, 0, 0)) };

// value: one Mac as a proof holds it: its vault, and the memory, keychain, field and sheet behind it, and the machines
// it runs.
export type Mac = {
    readonly field: Field;
    readonly guests: Guests;
    readonly keychain: Keychain;
    machines: readonly string[];
    // value: when each machine was made, for a proof to make one again; all at one moment until it does.
    readonly made: Map<string, string>;
    readonly presence: Presence;
    readonly shelf: Process;
    readonly vault: Vault;
};

// value: the creation that lives under an id, as the record of a machine names it; none for one that is not there.
export async function creationIn(
    { machines, made }: Pick<Mac, 'machines' | 'made'>,
    machine: string,
): Promise<string> {
    if (!machines.includes(machine)) {
        throw unknownMachine.of(machine);
    }
    return await Promise.resolve(`${machine}@${made.get(machine) ?? '20261130T000000Z'}`);
}

// value: the time a list is given, in the place of this computer's own.
export type Limit = NonNullable<Parameters<typeof compose>[0]['limit']>;

export function newMac(denied?: () => Promise<boolean>, limit?: Limit): Mac {
    const shelf = inProcess();
    const keychain = new Keychain();
    const field = new Field(typed);
    const presence = new Presence();
    const guests = new Guests();
    const fleet: { machines: readonly string[]; readonly made: Map<string, string> } = {
        machines: ['build', 'web'],
        made: new Map(),
    };
    const vault = compose({
        denied,
        clock,
        creation: async (_context, machine) => await creationIn(fleet, machine),
        field,
        guests,
        keychain,
        ...(limit === undefined ? {} : { limit }),
        machines: async () => await Promise.resolve(fleet.machines),
        presence,
        shelf,
        signIns: signIns({ github: signedIn }),
    });
    return {
        field,
        guests,
        keychain,
        get machines(): readonly string[] {
            return fleet.machines;
        },
        set machines(names: readonly string[]) {
            fleet.machines = names;
        },
        made: fleet.made,
        presence,
        shelf,
        vault,
    };
}

// value: the same Mac under its next engine: a vault composed again over what the last one left.
export function restart(mac: Mac): Mac {
    const { shelf, field, guests, keychain, presence } = mac;
    return {
        ...mac,
        vault: compose({
            clock,
            creation: async (_context, machine) => await creationIn(mac, machine),
            shelf,
            field,
            guests,
            keychain,
            presence,
            machines: async () => await Promise.resolve(mac.machines),
        }),
    };
}

// value: what a call answers, or the failure it threw.
export type Asked = { readonly error: Error | undefined; readonly out: unknown };

export async function ask(
    handlers: readonly Handler[],
    context: Context,
    name: string,
    input: unknown,
): Promise<Asked> {
    const handler = handlers.find((one) => one.meta().name === name);
    if (handler === undefined) {
        throw new Error(`no call ${name}`);
    }
    try {
        return { error: undefined, out: await handler.invoke(context, marshal(input)) };
    } catch (error) {
        return { error: error instanceof Error ? error : new Error(String(error)), out: undefined };
    }
}

// value: a call asked at this Mac, the owner having given his word.
export async function asked(mac: Mac, name: string, input: unknown): Promise<Asked> {
    return await ask(mac.vault.calls, given(background()), name, input);
}

// value: a call that must answer, its answer.
export async function must(mac: Mac, name: string, input: unknown): Promise<unknown> {
    const { error, out } = await asked(mac, name, input);
    if (error !== undefined) {
        throw error;
    }
    return out;
}

export async function list(mac: Mac): Promise<Listing> {
    const out = await must(mac, 'vault.list', {});
    assertListing(out);
    return out;
}

// value: the code of the failure an answer carries, empty when it carries none.
export function code(error: unknown): string {
    return held(error)?.mode.code ?? '';
}

// value: what a machine holds of a secret once it started again, its memory empty before; undefined when nothing.
export async function handed(
    mac: Pick<Mac, 'guests' | 'vault'>,
    machine: string,
    secret: string,
    context: Context = background(),
): Promise<Uint8Array | undefined> {
    mac.guests.forget(machine);
    await mac.vault.started(context, machine);
    return mac.guests.holds.get(`${machine}/${secret}`);
}

// value: the code of the failure an act threw, empty when it threw none.
export async function thrown(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        return code(error) || `not a failure: ${String(error)}`;
    }
    return '';
}
