import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { selfAssigned } from '../../../../hypervisor/contract/modes.ts';
import { joined, paused } from './said.ts';

// value: how long a machine booted onto the network is waited for at an address of its own and for its ssh there, in
// milliseconds from its boot (plan amendment 210), the first and the longest wait between two dials, and what is
// said while no such address was seen.
const onNetwork = 90_000;
const firstWait = 250;
const longest = 5000;
export const unseen =
    'no lease nor neighbour entry of its hardware address newer than its boot was seen';

// value: whether a dial failed for want of an answer at the address, or of an address: nothing listening yet, nothing
// answering at it, no route to it yet, or no address of the guest's own seen yet, a link-local one alone included.
function unanswered(error: unknown): boolean {
    if (held(error)?.mode.code === selfAssigned.code) {
        return true;
    }
    const codes = new Set([
        'ECONNREFUSED',
        'EHOSTDOWN',
        'EHOSTUNREACH',
        'ENETUNREACH',
        'ETIMEDOUT',
    ]);
    for (let at: unknown = error; typeof at === 'object' && at !== null;) {
        const code: unknown = Reflect.get(at, 'code');
        const message: unknown = Reflect.get(at, 'message');
        if (typeof code === 'string' && codes.has(code)) {
            return true;
        }
        if (
            typeof message === 'string' &&
            (message === unseen || /^dial tcp \S+: i\/o timeout$/u.test(message))
        ) {
            return true;
        }
        at = Reflect.get(at, 'cause');
    }
    return false;
}

// value: the machines a host booted onto the network at their last start, each with the moment its wait ends, and
// how long that wait is, in milliseconds: zero is 90 s.
export class Window {
    readonly span: number;
    readonly #ends = new Map<string, number>();

    constructor(span: number) {
        this.span = span === 0 ? onNetwork : span;
    }

    opened(name: string): void {
        this.#ends.set(name, Date.now() + this.span);
    }

    closed(name: string): void {
        this.#ends.delete(name);
    }

    holds(name: string): boolean {
        return this.#ends.has(name);
    }

    // invariant: a machine just booted onto the network is dialed at an address of its own newer than its boot, waited
    // for, and dialed again while no address is seen or nothing answers at it, each wait twice the one before, until
    // the window after its boot ends; it then fails in words that name what was waited for and the last thing met, and
    // the start stops it `machine.unreached`. A host key that is not the one pinned, a key it does not let in, or any
    // other failure of the dial ends it at once (plan amendment 210). A machine not booted onto the network is dialed
    // as it is handed.
    async dial<T>(
        context: Context,
        name: string,
        dial: () => Promise<T>,
        otherwise: () => Promise<T>,
    ): Promise<T> {
        const ends = this.#ends.get(name);
        if (ends === undefined) {
            return await otherwise();
        }
        for (let wait = firstWait; ; wait = Math.min(2 * wait, longest)) {
            try {
                return await dial();
            } catch (error) {
                const left = ends - Date.now();
                if (!unanswered(error)) {
                    throw error;
                }
                if (left <= 0) {
                    throw new Error(
                        `waited ${String(this.span / 1000)} s after its boot onto the network for an address of its own newer than the boot, and for its ssh to answer there: ${error instanceof Error ? error.message : String(error)}`,
                        { cause: error },
                    );
                }
                if (!(await paused(context, Math.min(wait, left)))) {
                    throw joined(error, context.signal.reason);
                }
            }
        }
    }
}
