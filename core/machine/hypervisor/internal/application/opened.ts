import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { behind, bridged } from '../../contract/hypervisor.ts';
import type { Lockdown, Stopped } from '../../contract/hypervisor.ts';
import { unaddressed, unbooted, unbridged } from '../../contract/modes.ts';
import type { Lent } from './lent.ts';

// value: how long a run an engine finds is given on each network, in seconds.
const foundWait = 5;

// value: a context that keeps the values of its parent and is never ended, so a cut outlives its caller.
export function withoutCancel(context: Context): Context {
    return { signal: new AbortController().signal, values: context.values };
}

// invariant: a failure of the technology is said as it is when it is declared, and as a boot that failed otherwise.
export function booted(name: string, error: unknown): FailureError {
    return held(error) ?? unbooted.because(name, error);
}

export async function boots(name: string, act: Promise<void>): Promise<void> {
    try {
        await act;
    } catch (error) {
        throw booted(name, error);
    }
}

// value: a private boot that leased no address, in the declared words of the run that ended it when it has any.
export function unleased(name: string, why: unknown): FailureError {
    return held(why) ?? (why === undefined ? unaddressed.of(name) : unaddressed.because(name, why));
}

// value: the Mac's default interface a guest is bridged onto; a Mac with none, or that cannot say, is `unbridged`.
export async function interfaceOf(
    technology: Lent,
    context: Context,
    name: string,
): Promise<string> {
    let onto: string;
    try {
        onto = await technology.interface(context);
    } catch (error) {
        throw unbridged.because(name, error);
    }
    if (onto === '') {
        throw unbridged.of(name);
    }
    return onto;
}

async function found(technology: Lent, context: Context, name: string): Promise<string> {
    for (const network of [bridged, behind]) {
        try {
            const address = await technology.address(context, name, network, foundWait);
            if (address !== '') {
                return address;
            }
        } catch {
            continue;
        }
    }
    return '';
}

const notRead = "it runs asked onto the network, and its lockdown's marker was not read on it";

// value: why a run an engine found is not read locked down, empty when its lockdown's marker was read on it.
export async function unread(
    technology: Lent,
    context: Context,
    name: string,
    lockdown: Lockdown | undefined,
): Promise<string> {
    if (lockdown === undefined) {
        return 'it runs asked onto the network, and no lockdown is there to read it';
    }
    const address = await found(technology, context, name);
    if (address === '') {
        return 'it runs asked onto the network, and no address of it was found to read its lockdown at';
    }
    try {
        const marker = await lockdown.lock(context, name, address);
        return marker.read ? '' : notRead;
    } catch {
        return notRead;
    }
}

const doubted = 'an engine ended during its private boot, so nothing proves its lockdown';

// invariant: this explicit check is for guests known to be on the network. One an engine left in its private boot has
// no lockdown to read, so it is stopped unread. One that cannot be stopped fails the check once every other was read.
export async function checked(
    context: Context,
    onNetwork: readonly string[],
    lockdown: Lockdown | undefined,
    host: {
        readonly technology: Lent;
        readonly found: (name: string) => void;
        readonly settle: (asked: Context, name: string) => Promise<void>;
        readonly stop: (asked: Context, name: string) => Promise<void>;
    },
): Promise<readonly Stopped[]> {
    const guests = await host.technology.guests(context);
    const stopped: Stopped[] = [];
    let left: undefined | { readonly error: unknown };
    for (const guest of guests) {
        if (!guest.running || !onNetwork.includes(guest.name)) {
            continue;
        }
        if ((await host.technology.pending?.held(context, guest.name)) === true) {
            try {
                await host.settle(withoutCancel(context), guest.name);
                stopped.push({ cause: doubted, name: guest.name });
            } catch (error) {
                left ??= { error };
            }
            continue;
        }
        host.found(guest.name);
        const why = await unread(host.technology, context, guest.name, lockdown);
        if (why === '') {
            continue;
        }
        await host.stop(withoutCancel(context), guest.name);
        stopped.push({ cause: why, name: guest.name });
    }
    if (left !== undefined) {
        throw left.error;
    }
    return stopped;
}
