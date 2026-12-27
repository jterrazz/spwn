import { restingOf } from '@spwn/core/extension';
import type { Context, Machine, Ran } from '@spwn/core/extension';

import {
    machineOff,
    noTailscale,
    refused,
    signedOut,
    unclear,
    unreadable,
} from '../../contract/ports.ts';
import { bridgesOf } from '../domain/behind.ts';
import type { Bridges } from '../domain/behind.ts';
import { listeners, lists } from '../domain/listeners.ts';
import type { Listener } from '../domain/listeners.ts';
import { link, unanswered } from '../domain/ports.ts';
import type { Entry } from '../domain/ports.ts';
import { read } from '../domain/tailnet.ts';
import type { Tailnet } from '../domain/tailnet.ts';
import { ended, firstLine, noProgram, off, served, set, status, without } from './tailscale.ts';

// value: the gateway of the bound a program the ports run is cut off at: a signal that ends at the bound, asked anew
// for each run, and the bound as the refusal says it.
export type Bound = { readonly after: () => AbortSignal; readonly spoken: string };

export type Found = 'gone' | 'other' | 'served' | 'unread';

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
            throw refused.of(`${name}: ${firstLine(ran)}`);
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

    // invariant: a machine shares beyond itself only when its Tailscale says it is signed in; one with none, one signed
    // out and one unclear are each refused as such, by the machine that would share, in the words said of it.
    async signedIn(context: Context, machine: Machine, said: string): Promise<void> {
        const ran = await this.#stated(context, machine, said);
        if (ran.exit === noProgram) {
            throw noTailscale.of(said);
        }
        if (ran.exit !== 0) {
            throw signedOut.of(said);
        }
    }

    // invariant: a machine has a Tailscale of its own when it says it is signed in, and none when it is absent or signed
    // out by its own words.
    async own(context: Context, machine: Machine): Promise<boolean> {
        const ran = await this.#stated(context, machine, machine.name());
        return ran.exit === 0;
    }

    // invariant: the networks a Mac gives its guests and the addresses it holds, as its own `ifconfig` says them; one
    // that cannot be read is unreadable, so nothing is carried to a guest by it.
    async bridges(context: Context, mac: Machine): Promise<Bridges> {
        const ran = await this.#reading(context, mac, ['ifconfig']);
        if (ran.exit !== 0) {
            throw unreadable.of(`${mac.name()}: \`ifconfig\` answered exit ${String(ran.exit)}`);
        }
        return bridgesOf(ran.output);
    }

    // value: what the network of a machine says of an entry now: served as Spwn set it, gone, its port given to
    // something else, or not read.
    async found(context: Context, machine: Machine, entry: Entry): Promise<Found> {
        try {
            const net = await this.tailnet(context, machine);
            if (net.has(entry)) {
                return 'served';
            }
            return net.holds(entry.served) ? 'other' : 'gone';
        } catch {
            return 'unread';
        }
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

    // invariant: the listeners are read by the program that lists them on the system the machine's facts name, never
    // asked of it, as its user; on a Mac, `lsof` that prints nothing and exits 1 found nothing that listens. A system
    // no program is known for, none among them, a run that fails otherwise, or a line read as no listener is
    // unreadable, never a machine where nothing listens.
    async listeners(context: Context, machine: Machine): Promise<readonly Listener[]> {
        const name = machine.name();
        const { system } = machine.facts();
        const command = Object.hasOwn(lists, system) ? lists[system] : undefined;
        if (command === undefined) {
            throw unreadable.of(
                `${name}: no program lists the listeners of the system "${system}"`,
            );
        }
        const ran = await this.#reading(context, machine, command);
        if (system === 'macos' && ran.exit === 1 && ran.output.trim() === '') {
            return [];
        }
        if (ran.exit !== 0) {
            throw unreadable.of(
                `${name}: \`${command.join(' ')}\` answered exit ${String(ran.exit)}`,
            );
        }
        try {
            return listeners(system, ran.output);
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

    // invariant: what a machine's Tailscale says of itself is signed in, signed out or absent; one that is there and
    // says anything else, asleep or failing, is unclear, never taken for none.
    async #stated(context: Context, machine: Machine, said: string): Promise<Ran> {
        const ran = await this.#reading(context, machine, status);
        if (ran.exit !== 0 && !without(ran)) {
            throw unclear.of(`${said}: ${firstLine(ran)}`);
        }
        return ran;
    }

    // value: a run that could not run is refused in the machine's name: it is stopped, or it could not be read.
    async #reading(context: Context, machine: Machine, command: readonly string[]): Promise<Ran> {
        try {
            return await this.#run(context, machine, command);
        } catch (error) {
            if (restingOf(error) === 'stopped') {
                throw machineOff.of(machine.name());
            }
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
