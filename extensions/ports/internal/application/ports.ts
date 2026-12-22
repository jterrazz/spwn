import type { Context, Machine } from '@spwn/core/extension';

import {
    audience,
    audiences,
    badURL,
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
import { port, shareable } from '../domain/ports.ts';
import type { Entry, Share } from '../domain/ports.ts';
import type { Table } from '../domain/table.ts';
import { reachable } from '../domain/url.ts';
import { Alone } from './alone.ts';
import { Networks } from './networks.ts';
import { Runner } from './runner.ts';
import type { Bound } from './runner.ts';
import { answer, save, tableOf } from './table.ts';
import { instead, still } from './tailscale.ts';

// value: who reaches a port that listens, in the words of the list, by its reach from the narrowest.
const reaches: readonly string[] = [audience.local, audience.private, needsYou];

type Served = Share & { readonly entry: Entry };

// value: the use cases of the ports of every machine, and how long each program they run may take. A change of a
// machine's table reads it, asks the private network and writes it back whole, one change at a time.
export class Ports {
    readonly #runner: Runner;
    readonly #networks: Networks;
    readonly #queue = new Alone();

    constructor(bound: Bound) {
        this.#runner = new Runner(bound);
        this.#networks = new Networks(this.#runner);
    }

    async opens(_context: Context, machine: Machine): Promise<void> {
        this.#networks.opened(machine);
        await Promise.resolve();
    }

    // invariant: label a listener without changing the reach of its widest address.
    async list(
        context: Context,
        machine: Machine,
        input: { readonly all: string },
    ): Promise<Answered> {
        const table = await tableOf(context, machine);
        const heard = await this.#runner.listeners(context, machine);
        const widest = (await this.#networks.behind(context, machine)) ? onTailnet : onNetwork;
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
                ...(one.program === undefined ? {} : { program: one.program }),
                reach: reaches[Math.min(one.reach(), widest)] ?? needsYou,
            }));
        return { ...this.#answer(machine, table), listening };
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

    // value: the name of the Mac that would serve a share of the machine beyond itself, none when the machine would.
    async through(context: Context, machine: Machine): Promise<string | undefined> {
        const server = await this.#networks.server(context, machine);
        return server === machine ? undefined : server.name();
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
            return this.#answer(machine, table);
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
                (await this.#networks.removed(context, machine, current.entry))
            ) {
                await save(context, machine, left);
                return this.#answer(machine, left);
            }
            await save(context, machine, left.owing(current.entry));
            throw still(name, current, this.#networks.through(current.entry));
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
        if (input.url !== '' && !reachable(input.url)) {
            throw badURL.of(`${machine.name()}: ${String(declared)}`);
        }
        const url = input.url === '' ? {} : { url: input.url };
        return await this.#alone(async () => {
            const before = await tableOf(context, machine);
            const table = before.declaring({ port: declared, via: input.via, ...url });
            await save(context, machine, table);
            return this.#answer(machine, table);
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
            return this.#answer(machine, left);
        });
    }

    // invariant: at each beat, every entry owed is asked of the network again, in the mode it was served in, and
    // forgotten once the network no longer serves it; a share whose entry the network no longer serves, taken back
    // outside Spwn or gone with the machine that served it, is forgotten and never served again by itself. A network
    // that could not be read changes nothing, and a machine that shares nothing beyond itself is asked nothing. An entry
    // a guest's Mac serves is asked of that Mac's network, and kept while no Mac was opened to ask (`beaten`); the Mac's
    // own beat takes back what it carries for a guest that is gone (`release`).
    async tick(context: Context, machine: Machine, _at: Date): Promise<void> {
        await this.#alone(async () => {
            if (this.#networks.carrier(machine)) {
                await this.#networks.release(context, machine);
            }
            const table = await tableOf(context, machine);
            const beyond = table.shares.some((one) => one.entry !== undefined);
            if (table.owed.length === 0 && !beyond) {
                return;
            }
            await save(context, machine, await this.#networks.beaten(context, machine, table));
        });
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
            return this.#answer(machine, table);
        }
        const server =
            to === audience.local ? machine : await this.#networks.server(context, machine);
        if (to !== audience.local) {
            const said = server === machine ? name : instead(server.name(), name, shared);
            await this.#runner.signedIn(context, server, said);
        }
        if (current?.entry !== undefined) {
            if (!(await this.#networks.removed(context, machine, current.entry))) {
                throw still(name, current, this.#networks.through(current.entry));
            }
            table = table.without(shared);
            await save(context, machine, table);
        }
        if (to === audience.local) {
            table = table.with({ link: `http://localhost:${String(shared)}`, port: shared, to });
            await save(context, machine, table);
            return this.#answer(machine, table);
        }
        const sharing = { shared, table, to };
        const { entry, said } = await this.#networks.place(context, machine, server, sharing);
        table = table.with({ entry, link: said, port: shared, to });
        await save(context, machine, table);
        return this.#answer(machine, table);
    }

    async #moved(
        context: Context,
        machine: Machine,
        moving: { readonly one: Served; readonly plain: boolean; readonly table: Table },
    ): Promise<Table> {
        const { one, plain, table } = moving;
        const aimed = await this.#networks.aimedAgain(context, machine, one.entry);
        const at = await this.#networks.takenBack(context, machine, one.entry);
        if (at === undefined) {
            throw still(machine.name(), one, this.#networks.through(one.entry));
        }
        const left = table.without(one.port);
        await save(context, machine, left);
        const { plain: _was, ...rest } = aimed;
        const entry: Entry = plain ? { ...rest, plain: true } : rest;
        const said = await this.#networks.serve(context, machine, at, entry);
        const next = left.with({ entry, link: said, port: one.port, to: one.to });
        await save(context, machine, next);
        return next;
    }

    #answer(machine: Machine, table: Table): Answered {
        return answer(machine.name(), table, this.#networks.through);
    }

    async #alone<T>(change: () => Promise<T>): Promise<T> {
        return await this.#queue.run(change);
    }
}
