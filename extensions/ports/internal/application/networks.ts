import { thisMac } from '@spwn/core/extension';
import type { Context, Machine } from '@spwn/core/extension';

import { unreadable } from '../../contract/ports.ts';
import { behindMac } from '../domain/behind.ts';
import type { Bridges } from '../domain/behind.ts';
import { onMac, reaching } from '../domain/ports.ts';
import type { Entry, Share } from '../domain/ports.ts';
import { Table } from '../domain/table.ts';
import type { Carried } from '../domain/table.ts';
import type { Tailnet } from '../domain/tailnet.ts';
import type { Runner } from './runner.ts';
import { save, tableOf } from './table.ts';
import { off, placed, throughMac } from './tailscale.ts';
import type { Sharing } from './tailscale.ts';

// value: an entry a network now serves, and the link it printed.
type Placed = { readonly entry: Entry; readonly said: string };

// invariant: an entry is aimed at a guest only while it proxies to where its Mac runs the guest, behind the Mac.
function aimed(entry: Entry, address: string, bridges: Bridges): boolean {
    return behindMac(address, bridges) && entry.target === reaching(address, entry.port);
}

async function carry(context: Context, mac: Machine, row: Carried, kept: boolean): Promise<void> {
    const table = await tableOf(context, mac);
    await save(context, mac, table.carrying(row, kept));
}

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

    // value: whether the machine is the Mac the engine runs on, whose beat looks after what it carries to its guests.
    carrier(machine: Machine): boolean {
        return this.#mac !== undefined && machine.name() === this.#mac.name();
    }

    // invariant: a share beyond a guest is served by the guest's own Tailscale when it is signed in, and by its Mac's
    // when the guest clearly has none, as the oracle shared a guest's port (`ports/calls/share.go`); one that says
    // neither is refused before the Mac is asked anything. A machine that is no guest, or a guest of an engine no Mac
    // was opened for, serves its own.
    async server(context: Context, machine: Machine): Promise<Machine> {
        const mac = this.#mac;
        if (!machine.guest() || mac === undefined) {
            return machine;
        }
        return (await this.#runner.own(context, machine)) ? machine : mac;
    }

    // invariant: a guest sits behind its Mac only when the Mac's hypervisor says it runs at an address of a network the
    // Mac gives its guests; a guest bridged onto the network around, one no Mac was opened for, and one whose address
    // cannot be read sit on that network, so what they listen on every interface is reached by it.
    async behind(context: Context, machine: Machine): Promise<boolean> {
        const mac = this.#mac;
        if (!machine.guest() || mac === undefined) {
            return false;
        }
        try {
            await this.#address(context, machine, mac);
            return true;
        } catch {
            return false;
        }
    }

    // value: the name of the Mac that serves an entry for its guest, none for an entry the machine serves itself.
    readonly through = (entry: Entry | undefined): string | undefined =>
        entry !== undefined && onMac(entry) ? (this.#mac?.name() ?? thisMac) : undefined;

    // value: who serves an entry: the guest's Mac when it proxies to the guest's address, else the machine itself.
    at(machine: Machine, entry: Entry): Machine | undefined {
        return onMac(entry) ? this.#mac : machine;
    }

    // invariant: an entry is taken back by the network that serves it, whose machine is answered; one of a Mac no
    // engine opened is never said taken back. One the Mac took back is no longer carried for the guest.
    async takenBack(
        context: Context,
        machine: Machine,
        entry: Entry,
    ): Promise<Machine | undefined> {
        const at = this.at(machine, entry);
        if (at === undefined || !(await this.#runner.remove(context, at, entry))) {
            return undefined;
        }
        if (at !== machine) {
            await carry(context, at, { entry, guest: machine.name() }, false);
        }
        return at;
    }

    async removed(context: Context, machine: Machine, entry: Entry): Promise<boolean> {
        return (await this.takenBack(context, machine, entry)) !== undefined;
    }

    // invariant: an entry served by a guest's Mac is carried for the guest before the Mac serves it, so none is ever
    // served that no beat of the Mac would take back; one carried but never served is forgotten at the Mac's next beat.
    async serve(context: Context, machine: Machine, at: Machine, entry: Entry): Promise<string> {
        if (at !== machine) {
            await carry(context, at, { entry, guest: machine.name() }, true);
        }
        return await this.#runner.serve(context, at, entry);
    }

    // invariant: an entry a guest's Mac serves again proxies to where the Mac's hypervisor runs the guest now, read
    // before anything is taken back: a guest no longer behind the Mac is refused, and its entry left as it is served.
    async aimedAgain(context: Context, machine: Machine, entry: Entry): Promise<Entry> {
        const mac = this.at(machine, entry);
        if (!onMac(entry) || mac === undefined || mac === machine) {
            return entry;
        }
        const address = await this.#address(context, machine, mac);
        return { ...entry, target: reaching(address, entry.port) };
    }

    async place(
        context: Context,
        machine: Machine,
        server: Machine,
        sharing: Sharing,
    ): Promise<Placed> {
        const entry = await this.chosen(context, machine, server, sharing);
        return { entry, said: await this.serve(context, machine, server, entry) };
    }

    // invariant: a share takes its entry of the network of the machine that serves it, which is only read: on its
    // own, at its own loopback; on its Mac's, proxied to the address the Mac's hypervisor says the guest runs at, never
    // one the guest says, and carried for that guest.
    async chosen(
        context: Context,
        machine: Machine,
        server: Machine,
        sharing: Sharing,
    ): Promise<Entry> {
        const { leaving } = sharing;
        const read = await this.#runner.tailnet(context, server);
        const net = leaving === undefined ? read : read.without(leaving);
        const asked = { ...sharing, name: machine.name(), net };
        return server === machine
            ? placed(asked)
            : throughMac({
                  ...asked,
                  address: await this.#address(context, machine, server),
                  busy: await this.#busy(context, server),
                  mac: server.name(),
              });
    }

    // invariant: the address a guest is reached at from its Mac is the one the Mac's hypervisor says, and is carried to
    // only when it is a guest's behind that Mac: none, `0.0.0.0`, an address of the Mac itself and one of the network
    // around it are refused, and nothing is served.
    async #address(context: Context, machine: Machine, mac: Machine): Promise<string> {
        const name = machine.name();
        const address = await mac.address(context, name);
        const bridges = await this.#runner.bridges(context, mac);
        if (!behindMac(address, bridges)) {
            const said = address === '' ? 'no address' : address;
            throw unreadable.of(
                `${name}: ${said}, where ${mac.name()} runs it, is no guest's behind it`,
            );
        }
        return address;
    }

    // value: the ports a program of the Mac itself listens on, which a guest's share never takes (`reserve.go`'s busy).
    async #busy(context: Context, mac: Machine): Promise<ReadonlySet<number>> {
        const heard = await this.#runner.listeners(context, mac);
        return new Set(heard.map((one) => one.port));
    }

    // invariant: at a beat, every entry owed is asked again and forgotten once gone, a share whose entry is no longer
    // served is forgotten, and one its Mac serves astray, its guest no longer at the address it proxies to, a guest
    // stopped or moved alike, is taken back and forgotten, or owed when the Mac keeps it: an address is never reached
    // in a guest's name by whatever leases it next. A network that cannot be read changes nothing.
    async beaten(context: Context, machine: Machine, table: Table): Promise<Table> {
        const { asked, net } = await this.reasked(context, machine, table);
        const astray = await this.#astray(context, machine, table);
        const owed = asked.filter((entry) => net(entry));
        const shares: Share[] = [];
        for (const one of table.shares) {
            const { entry } = one;
            if (entry === undefined || (net(entry) && !astray(entry))) {
                shares.push(one);
            } else if (net(entry) && !(await this.removed(context, machine, entry))) {
                owed.push(entry);
            }
        }
        const { carried, declared, plain } = table;
        return new Table({ carried, declared, owed, plain, shares });
    }

    async #astray(
        context: Context,
        machine: Machine,
        table: Table,
    ): Promise<(entry: Entry) => boolean> {
        const mac = this.#mac;
        const carried = table.shares.some((one) => one.entry !== undefined && onMac(one.entry));
        if (mac === undefined || !carried) {
            return () => false;
        }
        const bridges = await this.#runner.bridges(context, mac);
        const address = await mac.address(context, machine.name());
        return (entry) => onMac(entry) && !aimed(entry, address, bridges);
    }

    // invariant: at the Mac's beat, every entry it carries for a guest is taken back once the guest is gone, stopped
    // or moved, so no link of a deleted guest reaches the next one that leases its address; one the Mac no longer
    // serves is forgotten, one it would not take back is kept and asked again at the next beat. A Mac whose networks
    // cannot be read changes nothing.
    async release(context: Context, mac: Machine): Promise<void> {
        const table = await tableOf(context, mac);
        const { carried } = table;
        if (carried.length === 0) {
            return;
        }
        const bridges = await this.#runner.bridges(context, mac);
        const net = await this.#runner.tailnet(context, mac);
        const kept: Carried[] = [];
        for (const row of carried) {
            if (!net.has(row.entry)) {
                continue;
            }
            const address = await mac.address(context, row.guest);
            const stays =
                aimed(row.entry, address, bridges) ||
                !(await this.#runner.remove(context, mac, row.entry));
            if (stays) {
                kept.push(row);
            }
        }
        await save(context, mac, table.keeping(kept));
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
