import type { Context, Machine, Ran } from '@spwn/core/extension';

import { noTailscale, refused, signedOut, unreadable } from '../../contract/ports.ts';
import { listeners, lists } from '../domain/listeners.ts';
import type { Listener } from '../domain/listeners.ts';
import { link, unanswered } from '../domain/ports.ts';
import type { Entry } from '../domain/ports.ts';
import { read } from '../domain/tailnet.ts';
import type { Tailnet } from '../domain/tailnet.ts';
import { ended, firstLine, noProgram, off, served, set, status } from './tailscale.ts';

// value: the program that says a guest's address on the network of its Mac, by its kernel.
const addressed: Readonly<Record<string, readonly string[]>> = {
    Darwin: ['ipconfig', 'getifaddr', 'en0'],
    Linux: ['hostname', '-I'],
};

function firstIPv4(output: string): string | undefined {
    return output
        .split(/\s+/u)
        .find((word) => /^\d{1,3}(?:\.\d{1,3}){3}$/u.test(word) && !word.startsWith('127.'));
}

// value: the gateway of the bound a program the ports run is cut off at: a signal that ends at the bound, asked anew
// for each run, and the bound as the refusal says it.
export type Bound = { readonly after: () => AbortSignal; readonly spoken: string };

// value: what the ports run on a machine, each program bounded: Tailscale's status, what it serves, a share and a
// take-back, and the listeners.
export class Runner {
    readonly bound: Bound;

    constructor(bound: Bound) {
        this.bound = bound;
    }

    // value: the link the network printed once it serves the entry, or why it does not.
    async serve(context: Context, machine: Machine, entry: Entry): Promise<string> {
        const name = machine.name();
        const ran = await this.#reading(context, machine, set(entry));
        if (ran.exit === noProgram) {
            throw noTailscale.of(name);
        }
        if (ran.exit !== 0) {
            throw refused.of(`${name}: ${firstLine(ran.output, ran.exit)}`);
        }
        return link(ran.output, entry.plain === true);
    }

    // invariant: an entry is taken back only when the network serves it as Spwn set it: one gone already asks
    // nothing, and one the network serves otherwise is someone else's and is never touched. It is taken back by the
    // verb it was served by, and is gone once a read of the network after it no longer finds it; a network that cannot
    // be read keeps it owed.
    async remove(context: Context, machine: Machine, entry: Entry): Promise<boolean> {
        try {
            const before = await this.tailnet(context, machine);
            if (!before.has(entry)) {
                return true;
            }
            await this.tried(context, machine, off(entry));
            const after = await this.tailnet(context, machine);
            return !after.has(entry);
        } catch {
            return false;
        }
    }

    // invariant: a machine whose Tailscale says it is logged out shares nothing beyond itself, and one with no
    // Tailscale is refused as such.
    async signedIn(context: Context, machine: Machine): Promise<void> {
        const ran = await this.#reading(context, machine, status);
        if (ran.exit === noProgram) {
            throw noTailscale.of(machine.name());
        }
        if (ran.exit !== 0) {
            throw signedOut.of(machine.name());
        }
    }

    // invariant: a machine has a Tailscale of its own only when its Tailscale says it is signed in; one with none, or
    // signed out, has none.
    async own(context: Context, machine: Machine): Promise<boolean> {
        const ran = await this.#reading(context, machine, status);
        return ran.exit === 0;
    }

    // invariant: the address a guest has on the network its Mac gives it, as the guest says it: on Linux the first IPv4
    // of `hostname -I`, on a Mac the IPv4 of its first interface. A guest that says none is unreadable, never shared.
    async address(context: Context, machine: Machine): Promise<string> {
        const name = machine.name();
        const uname = await this.#reading(context, machine, ['uname', '-s']);
        const kernel = uname.exit === 0 ? uname.output.trim() : '';
        const command = Object.hasOwn(addressed, kernel) ? addressed[kernel] : undefined;
        if (command === undefined) {
            throw unreadable.of(
                `${name}: no program says the address of ${kernel === '' ? 'its kernel' : kernel}`,
            );
        }
        const ran = await this.#reading(context, machine, command);
        const found = ran.exit === 0 ? firstIPv4(ran.output) : undefined;
        if (found === undefined) {
            throw unreadable.of(`${name}: \`${command.join(' ')}\` said no address`);
        }
        return found;
    }

    async tailnet(context: Context, machine: Machine): Promise<Tailnet> {
        const name = machine.name();
        const ran = await this.#reading(context, machine, served);
        if (ran.exit === noProgram) {
            throw noTailscale.of(name);
        }
        if (ran.exit !== 0) {
            throw unreadable.of(
                `${name}: \`${served.join(' ')}\` answered exit ${String(ran.exit)}`,
            );
        }
        try {
            return read(ran.output);
        } catch (error) {
            throw unreadable.because(name, error);
        }
    }

    // invariant: the listeners are read by the program that lists them on the machine's kernel, as its user; on a
    // Mac, `lsof` that prints nothing and exits 1 found nothing that listens. A kernel no program is known for, a run
    // that fails otherwise, or a line read as no listener is unreadable, never a machine where nothing listens.
    async listeners(context: Context, machine: Machine): Promise<readonly Listener[]> {
        const name = machine.name();
        const uname = await this.#reading(context, machine, ['uname', '-s']);
        if (uname.exit !== 0) {
            throw unreadable.of(`${name}: \`uname -s\` answered exit ${String(uname.exit)}`);
        }
        const kernel = uname.output.trim();
        const command = Object.hasOwn(lists, kernel) ? lists[kernel] : undefined;
        if (command === undefined) {
            throw unreadable.of(`${name}: no program lists the listeners of ${kernel}`);
        }
        const ran = await this.#reading(context, machine, command);
        if (kernel === 'Darwin' && ran.exit === 1 && ran.output.trim() === '') {
            return [];
        }
        if (ran.exit !== 0) {
            throw unreadable.of(
                `${name}: \`${command.join(' ')}\` answered exit ${String(ran.exit)}`,
            );
        }
        try {
            return listeners(kernel, ran.output);
        } catch (error) {
            throw unreadable.because(name, error);
        }
    }

    // value: a run whose answer does not matter: a take-back, which a read of the network after it judges.
    async tried(context: Context, machine: Machine, command: readonly string[]): Promise<void> {
        try {
            await this.#run(context, machine, command);
        } catch {
            return;
        }
    }

    // value: a run that could not run is unreadable, in the machine's name.
    async #reading(context: Context, machine: Machine, command: readonly string[]): Promise<Ran> {
        try {
            return await this.#run(context, machine, command);
        } catch (error) {
            throw unreadable.because(machine.name(), error);
        }
    }

    // invariant: every program the ports run on a machine answers within the bound, or is cut off there and named as
    // the one that did not answer: a listener, Tailscale's status, what it serves, a share and a take-back alike.
    async #run(context: Context, machine: Machine, command: readonly string[]): Promise<Ran> {
        const bound = this.bound.after();
        const bounded: Context = {
            signal: AbortSignal.any([context.signal, bound]),
            values: context.values,
        };
        try {
            return await Promise.race([machine.run(bounded, ...command), ended(bound)]);
        } catch (error) {
            if (bound.aborted) {
                throw unanswered(command, this.bound.spoken);
            }
            throw error;
        }
    }
}
