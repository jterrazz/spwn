import { program, remember, strict, wire } from '@spwn/core/extension';
import type { Context, Machine } from '@spwn/core/extension';

import type { Ports as Answered } from '../../contract/answered.ts';
import { audience, needsYou, unreadable } from '../../contract/ports.ts';
import { onMachine } from '../domain/address.ts';
import type { Listener } from '../domain/listeners.ts';
import type { Entry } from '../domain/ports.ts';
import { Table } from '../domain/table.ts';
import { shown } from '../domain/url.ts';

// value: the history Spwn keeps the ports of a machine in, its last word alone: the whole table, written at once.
export const kept = 'ports';

const entryDocument = wire.document('', {
    port: wire.integer(),
    served: wire.integer(),
    funnel: wire.bool(),
    plain: wire.sometimes(wire.bool()),
    target: wire.text(),
});

const carriedDocument = wire.document('', { guest: wire.text(), entry: entryDocument });

const shareDocument = wire.document('', {
    port: wire.integer(),
    to: wire.text(),
    link: wire.text(),
    entry: wire.sometimes(entryDocument),
});

const declaredDocument = wire.document('', {
    port: wire.integer(),
    via: wire.text(),
    url: wire.sometimes(wire.text()),
});

const tableDocument = wire.document('', {
    plain: wire.sometimes(wire.bool()),
    shares: wire.list(shareDocument),
    declared: wire.list(declaredDocument),
    owed: wire.list(entryDocument),
    carried: wire.sometimes(wire.list(carriedDocument)),
});

// value: the table of the machine, its last word, or an empty one when none was written.
export async function tableOf(context: Context, machine: Machine): Promise<Table> {
    try {
        const said = await machine.history(context, kept);
        const last = said.at(-1);
        return last === undefined ? new Table() : new Table(strict(last, tableDocument));
    } catch (error) {
        throw unreadable.because(machine.name(), error);
    }
}

// value: what a table still has the network serve: each port shared beyond the machine, each entry owed a removal, and
// each one a Mac serves for a guest; nothing when the network serves none. A declared port is not Spwn's to take back.
export function stillServed(document: string): string | undefined {
    const table = new Table(strict(document, tableDocument));
    const ports = [
        ...table.shares.filter((one) => one.to !== audience.local).map((one) => one.port),
        ...table.owed.map((one) => one.port),
        ...table.carried.map((one) => one.entry.port),
    ];
    const said = [...new Set(ports)].toSorted((a, b) => a - b).join(', ');
    return said === ''
        ? undefined
        : `still shared on the network: ${said} (\`${program} ports unshare\`)`;
}

export async function save(context: Context, machine: Machine, table: Table): Promise<void> {
    try {
        await remember(context, machine, kept, table);
    } catch (error) {
        throw unreadable.because(machine.name(), error);
    }
}

// value: what a call answers of a table: its shares, its declarations and its entries owed, and no port that
// listens, which the list alone reads. A declaration's URL is answered to its path alone, and not at all when the one
// kept is no URL a declaration takes (`shown`). A share and an entry owed name the machine that serves them when it is
// another one, as `through` says it.
export function answer(
    machine: string,
    table: Table,
    through: (entry: Entry | undefined) => string | undefined,
): Answered {
    const served = (entry: Entry | undefined): { readonly through?: string } => {
        const by = through(entry);
        return by === undefined ? {} : { through: by };
    };
    return {
        machine,
        https: !table.plain,
        shares: table.shares.map((one) => ({
            port: one.port,
            to: one.to,
            link: one.link,
            ...served(one.entry),
        })),
        declared: table.declared.map((one) => {
            const url = shown(one.url ?? '');
            return { port: one.port, via: one.via, ...(url === undefined ? {} : { url }) };
        }),
        owed: table.owed.map((one) => ({
            port: one.port,
            served: one.served,
            to: one.funnel ? audience.public : audience.private,
            ...served(one),
        })),
        listening: [],
    };
}

// value: what the page says on the overview: how many ports are shared, and how many of them the internet reaches.
export async function brief(context: Context, machine: Machine): Promise<string> {
    let table: Table;
    try {
        table = await tableOf(context, machine);
    } catch {
        return 'Not read';
    }
    if (table.shares.length === 0) {
        return 'Nothing shared';
    }
    const open = table.shares.filter((one) => one.to === audience.public).length;
    const line = `${String(table.shares.length)} shared`;
    return open > 0 ? `${line} · ${String(open)} public` : line;
}

// value: who reaches a port that listens, in the words of the list, by its reach from the narrowest.
const reaches: readonly string[] = [audience.local, audience.private, needsYou];

// value: the ports that listen and are neither shared nor declared, each by who reaches it, none past the widest reach
// the machine's network gives; those only the machine reaches are left out unless all are asked.
export function others(
    heard: readonly Listener[],
    table: Table,
    asked: { readonly all: boolean; readonly widest: number },
): Answered['listening'] {
    const known = new Set([...table.shares, ...table.declared].map((one) => one.port));
    return heard
        .filter((one) => !known.has(one.port) && (one.reach() !== onMachine || asked.all))
        .map((one) => ({
            on: one.on,
            port: one.port,
            ...(one.program === undefined ? {} : { program: one.program }),
            reach: reaches[Math.min(one.reach(), asked.widest)] ?? needsYou,
        }));
}
