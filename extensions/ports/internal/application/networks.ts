import type { Context, Machine } from '@spwn/core/extension';

import { onMac } from '../domain/ports.ts';
import type { Entry } from '../domain/ports.ts';
import type { Table } from '../domain/table.ts';
import type { Tailnet } from '../domain/tailnet.ts';
import type { Runner } from './runner.ts';
import { off, placed, throughMac } from './tailscale.ts';

// value: an entry a network now serves, and the link it printed.
type Placed = { readonly entry: Entry; readonly said: string };

// value: what a share asks of a network: the table of the machine, its port and its audience.
type Sharing = { readonly shared: number; readonly table: Table; readonly to: string };

// value: the networks the ports of a machine are served on: its own Tailscale, and, for a guest, its Mac's, the Mac
// the engine runs on, handed as the engine opens.
export class Networks {
    readonly #runner: Runner;
    #mac: Machine | undefined;

    constructor(runner: Runner) {
        this.#runner = runner;
    }

    // invariant: the Mac the engine runs on is the Mac of every guest it reaches, so its handle, handed as the engine
    // opens, is the one a guest's share is served through; a guest handed there is never taken for it.
    opened(machine: Machine): void {
        if (!machine.guest()) {
            this.#mac = machine;
        }
    }

    // invariant: a share beyond a guest is served by the guest's own Tailscale when it is signed in, and otherwise by
    // its Mac's, as the oracle shared a guest's port (`ports/calls/share.go`); a machine that is no guest, or a guest
    // of an engine no Mac was opened for, serves its own.
    async server(context: Context, machine: Machine): Promise<Machine> {
        const mac = this.#mac;
        if (!machine.guest() || mac === undefined) {
            return machine;
        }
        return (await this.#runner.own(context, machine)) ? machine : mac;
    }

    // value: who serves an entry: the guest's Mac when it proxies to the guest's address, else the machine itself.
    at(machine: Machine, entry: Entry): Machine | undefined {
        return onMac(entry) ? this.#mac : machine;
    }

    // invariant: an entry is taken back by the network that serves it, whose machine is answered; one of a Mac no
    // engine opened is never said taken back.
    async takenBack(
        context: Context,
        machine: Machine,
        entry: Entry,
    ): Promise<Machine | undefined> {
        const at = this.at(machine, entry);
        return at !== undefined && (await this.#runner.remove(context, at, entry)) ? at : undefined;
    }

    async removed(context: Context, machine: Machine, entry: Entry): Promise<boolean> {
        return (await this.takenBack(context, machine, entry)) !== undefined;
    }

    // invariant: a share is placed on the network of the machine that serves it, read before a port is taken: on its
    // own, at its own loopback; on its Mac's, proxied to the guest's address.
    async place(
        context: Context,
        machine: Machine,
        server: Machine,
        sharing: Sharing,
    ): Promise<Placed> {
        const net = await this.#runner.tailnet(context, server);
        const asked = { ...sharing, name: machine.name(), net };
        const entry =
            server === machine
                ? placed(asked)
                : throughMac({
                      ...asked,
                      address: await this.#runner.address(context, machine),
                      busy: await this.#busy(context, server),
                      mac: server.name(),
                  });
        return { entry, said: await this.#runner.serve(context, server, entry) };
    }

    // value: the ports a program of the Mac itself listens on, which a guest's share never takes (`reserve.go`'s busy).
    async #busy(context: Context, mac: Machine): Promise<ReadonlySet<number>> {
        const heard = await this.#runner.listeners(context, mac);
        return new Set(heard.map((one) => one.port));
    }

    // value: whether each entry of the table is still served once every entry owed is asked again of the network
    // that serves it; the entries still owed are the ones asked.
    async reasked(
        context: Context,
        machine: Machine,
        table: Table,
    ): Promise<{ readonly asked: readonly Entry[]; readonly net: (entry: Entry) => boolean }> {
        const first = await this.served(context, machine, table);
        const asked = table.owed.filter((entry) => first(entry));
        for (const entry of asked) {
            const at = this.at(machine, entry);
            if (at !== undefined) {
                await this.#runner.tried(context, at, off(entry));
            }
        }
        const net = asked.length > 0 ? await this.served(context, machine, table) : first;
        return { asked, net };
    }

    // value: whether the network that serves each entry of the table serves it, each network read once; an entry of a
    // Mac no engine opened is said served, so nothing of it is forgotten.
    async served(
        context: Context,
        machine: Machine,
        table: Table,
    ): Promise<(entry: Entry) => boolean> {
        const entries = [
            ...table.owed,
            ...table.shares.flatMap((one) => (one.entry === undefined ? [] : [one.entry])),
        ];
        const mac = this.#mac;
        const own: Tailnet | undefined = entries.some((one) => !onMac(one))
            ? await this.#runner.tailnet(context, machine)
            : undefined;
        const its: Tailnet | undefined =
            mac !== undefined && entries.some((one) => onMac(one))
                ? await this.#runner.tailnet(context, mac)
                : undefined;
        return (entry) => {
            const net = onMac(entry) ? its : own;
            return net === undefined || net.has(entry);
        };
    }
}
