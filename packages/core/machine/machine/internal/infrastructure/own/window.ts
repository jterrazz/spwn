import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { paused } from '../../../../../kernel/confirmation/paused.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { selfAssigned } from '../../../../hypervisor/contract/modes.ts';
import { changed, quiet } from './notes.ts';
import type { Silence } from './notes.ts';
import { joined } from './said.ts';

// value: how long a machine booted onto the network is waited for at an address of its own and for its ssh there, in
// milliseconds from its boot, the first and the longest wait between two dials, and what is said while no such address
// was seen.
const onNetwork = 90_000;
const firstWait = 250;
const longest = 5000;
export const unseen =
    'no lease nor neighbour entry of its hardware address newer than its boot was seen; ' +
    'the Local Network permission of the app that runs Spwn may be off, in System Settings, Privacy & Security, Local Network';

// value: whether a dial failed for want of an answer at the address, or of an address: nothing listening yet, nothing
// answering at it, no route to it yet, or no address of the guest's own seen yet, a link-local one alone included.
export function unanswered(error: unknown): boolean {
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

// value: the machines a host booted onto the network, or behind the Mac once locked down, at their last start, each
// with the moment its wait ends and what that wait is for, and how long a wait is, in milliseconds: zero is 90 s.
export class Window {
    readonly span: number;
    readonly #ends = new Map<string, { readonly ends: number; readonly what: string }>();

    // value: the machines whose last start changed their password, by their ids, until their owner is told.
    readonly #changed = new Set<string>();

    // value: the machines whose last start ended by this Mac's key, as their agent answers nothing, by their ids,
    // with why.
    readonly #silent = new Map<string, Silence>();

    // value: what the last start of a machine has to say of its public password, by their ids, until it is told.
    readonly #notes = new Map<string, string>();

    // value: the machines whose last start left them behind the Mac, whatever network their records say, by their ids.
    readonly #stays = new Set<string>();

    constructor(span: number) {
        this.span = span === 0 ? onNetwork : span;
    }

    // value: a machine just booted, onto the network unless it was booted behind the Mac.
    opened(name: string, behind = false): void {
        const what = behind
            ? 'after its boot behind the Mac for its ssh to answer'
            : 'after its boot onto the network for an address of its own newer than the boot, and for its ssh to answer there';
        this.#ends.set(name, { ends: Date.now() + this.span, what });
    }

    closed(name: string): void {
        this.#ends.delete(name);
        this.#silent.delete(name);
        this.#notes.delete(name);
        this.#stays.delete(name);
    }

    silent(id: string, why: Silence): void {
        this.#silent.set(id, why);
    }

    isSilent(id: string): boolean {
        return this.#silent.has(id);
    }

    notes(id: string, says: string): void {
        this.#notes.set(id, says);
    }

    stays(id: string, says: string): void {
        this.#stays.add(id);
        this.notes(id, says);
    }

    isStaying(id: string): boolean {
        return this.#stays.has(id);
    }

    tells(id: string): void {
        this.#changed.add(id);
    }

    told(id: string): string | undefined {
        const silence = this.#silent.get(id);
        const note = this.#notes.get(id);
        this.#notes.delete(id);
        const notes = [
            ...(note === undefined ? [] : [note]),
            ...(this.#changed.delete(id) ? [changed(id)] : []),
            ...(silence === undefined ? [] : [quiet(id, silence)]),
        ];
        return notes.length === 0 ? undefined : notes.join(' ');
    }

    holds(name: string): boolean {
        return this.#ends.has(name);
    }

    // invariant: a machine just booted onto the network is dialed at an address of its own newer than its boot, waited
    // for, and dialed again while no address is seen or nothing answers at it, each wait twice the one before, until
    // the window after its boot ends; it then fails in words that name what was waited for and the last thing met, and
    // the start stops it `machine.unreached`. A host key that is not the one pinned, a key it does not let in, or any
    // other failure of the dial ends it at once. A machine locked down and kept behind the Mac is waited for the same
    // way, located again at each dial, so an address its earlier run left is never the only one tried. Any other
    // machine is dialed as it is handed.
    async dial<T>(
        context: Context,
        name: string,
        dial: () => Promise<T>,
        otherwise: () => Promise<T>,
    ): Promise<T> {
        const waited = this.#ends.get(name);
        if (waited === undefined) {
            return await otherwise();
        }
        const { ends, what } = waited;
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
                        `waited ${String(this.span / 1000)} s ${what}: ${error instanceof Error ? error.message : String(error)}`,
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
