import type { Context, Machine, Sight } from '@spwn/core/extension';

import type { Ports as Answered } from '../../contract/answered.ts';
import {
    audience,
    badURL,
    notDeclared,
    notShared,
    routes,
    taken,
    unknownRoute,
} from '../../contract/ports.ts';
import { onNetwork, onTailnet } from '../domain/address.ts';
import type { Entry, Share } from '../domain/ports.ts';
import type { Table } from '../domain/table.ts';
import { reachable } from '../domain/url.ts';
import { Alone } from './alone.ts';
import { plainOf, portOf, serverOf, wanted } from './asked.ts';
import type { Asking, Wanted } from './asked.ts';
import { Networks } from './networks.ts';
import { Plans } from './plans.ts';
import { Runner } from './runner.ts';
import type { Bound } from './runner.ts';
import { asClosed, asShown, markOf, unreadOf } from './shown.ts';
import { answer, others, save, tableOf } from './table.ts';
import { still } from './tailscale.ts';

type Served = Share & { readonly entry: Entry };

// value: the use cases of the ports of every machine, and how long each program they run may take. A change of a
// machine's table reads it, asks the private network and writes it back whole, one change at a time.
export class Ports {
    readonly plans: Plans;
    readonly #asking: Asking;
    readonly #runner: Runner;
    readonly #networks: Networks;
    readonly #queue = new Alone();

    constructor(bound: Bound) {
        this.#runner = new Runner(bound);
        this.#networks = new Networks(this.#runner);
        this.#asking = { networks: this.#networks, runner: this.#runner };
        this.plans = new Plans(this.#asking, this.#queue);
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
        const at = machine.now();
        const table = await tableOf(context, machine);
        const heard = await this.#runner.listeners(context, machine);
        const widest = (await this.#networks.behind(context, machine)) ? onTailnet : onNetwork;
        const listening = others(heard, table, { all: input.all === 'true', widest });
        return { ...this.#answer(machine, table), listening, at };
    }

    async share(
        context: Context,
        machine: Machine,
        input: { readonly port: string; readonly to: string },
    ): Promise<Answered> {
        const asked = wanted(machine.name(), input);
        return await this.#alone(async () => await this.#shared(context, machine, asked));
    }

    // value: the name of the Mac that would serve a share of the machine beyond itself, none when the machine would.
    async through(context: Context, machine: Machine): Promise<string | undefined> {
        const server = await this.#networks.server(context, machine);
        return server === machine ? undefined : server.name();
    }

    // value: the mark of what a share to the internet would open, which its question carries, or that who reaches the
    // port now could not be read: once it can be, the word typed for that asks again.
    async shown(context: Context, machine: Machine, input: { port: string }): Promise<Sight> {
        const shared = portOf(input.port);
        const server = await this.#networks.server(context, machine);
        try {
            const table = await tableOf(context, machine);
            return { seen: markOf({ current: table.share(shared), machine, server, shared }) };
        } catch {
            return {
                now: 'Spwn could not read who reaches this port now, so it cannot tell if that changes before you answer',
                seen: unreadOf(machine, shared),
            };
        }
    }

    // invariant: `off` serves every private share of the machine, those made after it included, over plain http, and
    // `on` over https; a public share stays https, the one scheme Funnel takes. A share served by the other scheme is
    // taken back first by the scheme it was served in, then served by the new one: when the network does not take it
    // back, it is still what it was and the switch stops there and says so. The scheme is kept before any share moves,
    // so a share made after a switch that stopped is served by it. A port the network gave to something else since is
    // never taken from it: the switch is refused before the scheme or any share changes,
    // and one taken while it moves the others stops it there.
    async https(
        context: Context,
        machine: Machine,
        input: { readonly state: string },
    ): Promise<Answered> {
        const plain = plainOf(input.state);
        return await this.#alone(async () => {
            let table = await tableOf(context, machine);
            for (const one of table.moving(plain)) {
                await this.#untaken(context, machine, one);
            }
            if (table.plain !== plain) {
                table = table.served(plain);
                await save(context, machine, table);
            }
            const moved: number[] = [];
            for (const one of table.moving(plain)) {
                await this.#untaken(context, machine, one, moved);
                table = await this.#moved(context, machine, { one, plain, table });
                moved.push(one.port);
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
        const shared = portOf(input.port);
        return await this.#alone(async () => {
            const table = await tableOf(context, machine);
            const current = table.share(shared);
            if (current === undefined) {
                throw notShared.of(`${name}: ${String(shared)}`);
            }
            asClosed(context, machine, current);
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
        const declared = portOf(input.port);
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
        const declared = portOf(input.port);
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

    // invariant: a share reaches the audience it names, and the private network when it names none, as the command's
    // words say: a default never reaches the internet, which a share reaches only once `--confirm public` gave its
    // word. A port already shared to that audience changes nothing. A share that was served before is taken back from
    // the private network in the mode it was served in, before anything else is set: when the network does not take it
    // back, nothing changes and the share is still what it was. A share beyond the machine needs Tailscale signed in,
    // reads what the network serves before it takes a port, and never takes a port the network serves anything on: a
    // private share is served on its own port, a public one on the first port the internet reaches that is free.
    async #shared(context: Context, machine: Machine, asked: Wanted): Promise<Answered> {
        const { shared, to } = asked;
        const name = machine.name();
        let table = await tableOf(context, machine);
        const current = table.share(shared);
        if (current?.to === to) {
            return this.#answer(machine, table);
        }
        const server = await serverOf(this.#asking, context, machine, asked);
        if (to === audience.public) {
            asShown(context, { current, machine, server, shared });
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

    // invariant: asked of every link before the switch changes anything, and of each again just before it moves, so a
    // port another program took during the switch is not taken from it either, and the links that moved before it are said.
    async #untaken(
        context: Context,
        machine: Machine,
        { entry, port }: Served,
        moved: readonly number[] = [],
    ): Promise<void> {
        const serving = this.#networks.at(machine, entry) ?? machine;
        if ((await this.#runner.found(context, serving, entry)) === 'other') {
            const before = moved.length === 0 ? '' : `, once ${moved.join(', ')} had moved`;
            throw taken.of(`${machine.name()}: ${String(port)}${before}`);
        }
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
