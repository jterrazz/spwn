import type { Context, Machine } from '@spwn/core/extension';

import {
    audience,
    audiences,
    needsYou,
    notAPort,
    notDeclared,
    notShared,
    reserved,
    routes,
    schemes,
    unknownAudience,
    unknownRoute,
    unknownScheme,
    unnamed,
} from '../../contract/ports.ts';
import type { Ports as Answered } from '../../contract/ports.ts';
import { onMachine, onNetwork, onTailnet } from '../domain/address.ts';
import { onMac, port, shareable } from '../domain/ports.ts';
import type { Entry, Share } from '../domain/ports.ts';
import { Table } from '../domain/table.ts';
import type { Tailnet } from '../domain/tailnet.ts';
import { Runner } from './runner.ts';
import type { Bound } from './runner.ts';
import { answer, save, tableOf } from './table.ts';
import { off, placed, still, throughMac } from './tailscale.ts';

// value: who reaches a port that listens, in the words of the list, by its reach from the narrowest.
const reaches: readonly string[] = [audience.local, audience.private, needsYou];

type Served = Share & { readonly entry: Entry };

// value: the use cases of the ports of every machine, and how long each program they run may take. A change of a
// machine's table reads it, asks the private network and writes it back whole, one change at a time.
export class Ports {
    readonly #runner: Runner;
    #held: Promise<void> = Promise.resolve();
    #mac: Machine | undefined;

    constructor(bound: Bound) {
        this.#runner = new Runner(bound);
    }

    // invariant: the Mac the engine runs on is the Mac of every guest it reaches, so its handle, handed as the engine
    // opens, is the one a guest's share is served through; a guest handed there is never taken for it.
    async opens(_context: Context, machine: Machine): Promise<void> {
        if (!machine.guest()) {
            this.#mac = machine;
        }
        await Promise.resolve();
    }

    // invariant: the list says what Spwn shares and was told of, then every other port a program of the machine
    // listens on, by who reaches it, the widest of its addresses; a port the machine alone reaches is listed only with
    // `--all`. A guest sits behind its Mac's network, so what it listens on every interface reaches its Mac and the
    // private network alone, never the network around (the oracle's `BehindMac`). A machine whose listeners cannot be
    // read lists nothing.
    async list(
        context: Context,
        machine: Machine,
        input: { readonly all: string },
    ): Promise<Answered> {
        const table = await tableOf(context, machine);
        const heard = await this.#runner.listeners(context, machine);
        const widest = machine.guest() ? onTailnet : onNetwork;
        const known = new Set([
            ...table.shares.map((one) => one.port),
            ...table.declared.map((one) => one.port),
        ]);
        const listening = heard
            .filter(
                (one) =>
                    !known.has(one.port) && (one.reach() !== onMachine || input.all === 'true'),
            )
            .map((one) => ({
                on: one.on,
                port: one.port,
                reach: reaches[Math.min(one.reach(), widest)] ?? needsYou,
            }));
        return { ...answer(machine.name(), table), listening };
    }

    // invariant: a share reaches the audience it names, and the private network when it names none, as the command's
    // words say: a default never reaches the internet, which a share reaches only once `--confirm public` gave its
    // word. A port already shared to that audience changes nothing. A share that was served before is taken back from
    // the private network in the mode it was served in, before anything else is set: when the network does not take it
    // back, nothing changes and the share is still what it was. A share beyond the machine needs Tailscale signed in,
    // reads what the network serves before it takes a port, and never takes a port the network serves anything on: a
    // private share is served on its own port, a public one on the first port the internet reaches that is free.
    async share(
        context: Context,
        machine: Machine,
        input: { readonly port: string; readonly to: string },
    ): Promise<Answered> {
        const name = machine.name();
        const shared = shareable(input.port);
        if (shared === 'reserved') {
            throw reserved.of(`${name}: ${input.port}`);
        }
        if (shared === 'not-a-port') {
            throw notAPort.of(input.port);
        }
        const to = input.to === '' ? unnamed : input.to;
        if (!audiences.includes(to)) {
            throw unknownAudience.of(input.to);
        }
        return await this.#alone(async () => await this.#shared(context, machine, shared, to));
    }

    // invariant: `off` serves every private share of the machine, those made after it included, over plain http, and
    // `on` over https; a public share stays https, the one scheme Funnel takes. A share served by the other scheme is
    // taken back first by the scheme it was served in, then served by the new one: when the network does not take it
    // back, it is still what it was and the switch stops there and says so. The scheme is kept before any share moves,
    // so a share made after a switch that stopped is served by it.
    async https(
        context: Context,
        machine: Machine,
        input: { readonly state: string },
    ): Promise<Answered> {
        if (!schemes.includes(input.state)) {
            throw unknownScheme.of(input.state);
        }
        const plain = input.state === 'off';
        return await this.#alone(async () => {
            let table = await tableOf(context, machine);
            if (table.plain !== plain) {
                table = table.served(plain);
                await save(context, machine, table);
            }
            const moving = table.shares.filter(
                (one): one is Served =>
                    one.entry !== undefined &&
                    !one.entry.funnel &&
                    (one.entry.plain ?? false) !== plain,
            );
            for (const one of moving) {
                table = await this.#moved(context, machine, { one, plain, table });
            }
            return answer(machine.name(), table);
        });
    }

    // invariant: unsharing forgets the share at once, so it is never shared again until asked; its entry is taken back
    // from the private network in the mode it was served in, and one the network did not take back is owed, asked
    // again at every beat, and holds its port from every other share until it goes.
    async unshare(
        context: Context,
        machine: Machine,
        input: { readonly port: string },
    ): Promise<Answered> {
        const name = machine.name();
        const shared = port(input.port);
        if (shared === undefined) {
            throw notAPort.of(input.port);
        }
        return await this.#alone(async () => {
            const table = await tableOf(context, machine);
            const current = table.share(shared);
            if (current === undefined) {
                throw notShared.of(`${name}: ${String(shared)}`);
            }
            const left = table.without(shared);
            if (
                current.entry === undefined ||
                (await this.#removed(context, machine, current.entry))
            ) {
                await save(context, machine, left);
                return answer(name, left);
            }
            await save(context, machine, left.owing(current.entry));
            throw still(name, shared, current.to);
        });
    }

    async declare(
        context: Context,
        machine: Machine,
        input: { readonly port: string; readonly url: string; readonly via: string },
    ): Promise<Answered> {
        const declared = port(input.port);
        if (declared === undefined) {
            throw notAPort.of(input.port);
        }
        if (!routes.includes(input.via)) {
            throw unknownRoute.of(input.via);
        }
        const url = input.url === '' ? {} : { url: input.url };
        return await this.#alone(async () => {
            const before = await tableOf(context, machine);
            const table = before.declaring({ port: declared, via: input.via, ...url });
            await save(context, machine, table);
            return answer(machine.name(), table);
        });
    }

    async undeclare(
        context: Context,
        machine: Machine,
        input: { readonly port: string },
    ): Promise<Answered> {
        const declared = port(input.port);
        if (declared === undefined) {
            throw notAPort.of(input.port);
        }
        return await this.#alone(async () => {
            const table = await tableOf(context, machine);
            if (!table.declared.some((one) => one.port === declared)) {
                throw notDeclared.of(`${machine.name()}: ${String(declared)}`);
            }
            const left = table.undeclaring(declared);
            await save(context, machine, left);
            return answer(machine.name(), left);
        });
    }

    // invariant: at each beat, every entry owed is asked of the network again, in the mode it was served in, and
    // forgotten once the network no longer serves it; a share whose entry the network no longer serves, taken back
    // outside Spwn or gone with the machine that served it, is forgotten and never served again by itself. A network
    // that could not be read changes nothing, and a machine that shares nothing beyond itself is asked nothing. An entry
    // a guest's Mac serves is asked of that Mac's network, and kept while no Mac was opened to ask.
    async tick(context: Context, machine: Machine, _at: Date): Promise<void> {
        await this.#alone(async () => {
            const table = await tableOf(context, machine);
            const beyond = table.shares.some((one) => one.entry !== undefined);
            if (table.owed.length === 0 && !beyond) {
                return;
            }
            const first = await this.#served(context, machine, table);
            const asked = table.owed.filter((entry) => first(entry));
            for (const entry of asked) {
                const at = this.#at(machine, entry);
                if (at !== undefined) {
                    await this.#runner.tried(context, at, off(entry));
                }
            }
            const net = asked.length > 0 ? await this.#served(context, machine, table) : first;
            const next = new Table({
                declared: table.declared,
                owed: asked.filter((entry) => net(entry)),
                plain: table.plain,
                shares: table.shares.filter((one) => one.entry === undefined || net(one.entry)),
            });
            await save(context, machine, next);
        });
    }

    // invariant: a share beyond a guest is served by the guest's own Tailscale when it is signed in, and otherwise by
    // its Mac's, as the oracle shared a guest's port (`ports/calls/share.go`); a machine that is no guest, or a guest
    // of an engine no Mac was opened for, serves its own.
    async #server(context: Context, machine: Machine): Promise<Machine> {
        const mac = this.#mac;
        if (!machine.guest() || mac === undefined) {
            return machine;
        }
        return (await this.#runner.own(context, machine)) ? machine : mac;
    }

    // value: the machine whose network serves an entry of the machine: its Mac for an entry proxied to its address,
    // none while no Mac was opened, and the machine itself for every other.
    #at(machine: Machine, entry: Entry): Machine | undefined {
        return onMac(entry) ? this.#mac : machine;
    }

    // invariant: an entry is taken back by the network that serves it; one of a Mac no engine opened is never said
    // taken back.
    async #removed(context: Context, machine: Machine, entry: Entry): Promise<boolean> {
        const at = this.#at(machine, entry);
        return at !== undefined && (await this.#runner.remove(context, at, entry));
    }

    // value: whether the network that serves each entry of the table serves it, each network read once; an entry of a
    // Mac no engine opened is said served, so nothing of it is forgotten.
    async #served(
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

    async #shared(
        context: Context,
        machine: Machine,
        shared: number,
        to: string,
    ): Promise<Answered> {
        const name = machine.name();
        let table = await tableOf(context, machine);
        const current = table.share(shared);
        if (current?.to === to) {
            return answer(name, table);
        }
        const server = to === audience.local ? machine : await this.#server(context, machine);
        if (to !== audience.local) {
            await this.#runner.signedIn(context, server);
        }
        if (current?.entry !== undefined) {
            if (!(await this.#removed(context, machine, current.entry))) {
                throw still(name, shared, current.to);
            }
            table = table.without(shared);
            await save(context, machine, table);
        }
        if (to === audience.local) {
            table = table.with({ link: `http://localhost:${String(shared)}`, port: shared, to });
            await save(context, machine, table);
            return answer(name, table);
        }
        const net = await this.#runner.tailnet(context, server);
        const asked = { name, net, shared, table, to };
        const entry =
            server === machine
                ? placed(asked)
                : throughMac({
                      ...asked,
                      address: await this.#runner.address(context, machine),
                      mac: server.name(),
                  });
        const said = await this.#runner.serve(context, server, entry);
        table = table.with({ entry, link: said, port: shared, to });
        await save(context, machine, table);
        return answer(name, table);
    }

    async #moved(
        context: Context,
        machine: Machine,
        moving: { readonly one: Served; readonly plain: boolean; readonly table: Table },
    ): Promise<Table> {
        const { one, plain, table } = moving;
        const at = this.#at(machine, one.entry);
        if (at === undefined || !(await this.#runner.remove(context, at, one.entry))) {
            throw still(machine.name(), one.port, one.to);
        }
        const left = table.without(one.port);
        await save(context, machine, left);
        const { plain: _was, ...rest } = one.entry;
        const entry: Entry = plain ? { ...rest, plain: true } : rest;
        const said = await this.#runner.serve(context, at, entry);
        const next = left.with({ entry, link: said, port: one.port, to: one.to });
        await save(context, machine, next);
        return next;
    }

    // invariant: one change of a table at a time: each waits for the one before it, whatever it answered.
    async #alone<T>(change: () => Promise<T>): Promise<T> {
        const before = this.#held;
        const turn = Promise.withResolvers<undefined>();
        this.#held = turn.promise;
        try {
            await before;
            return await change();
        } finally {
            turn.resolve(undefined);
        }
    }
}
