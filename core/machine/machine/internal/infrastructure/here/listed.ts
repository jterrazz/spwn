import { thisMac } from '../../../../../extension/machine.ts';
import type { Document } from '../../../../../extension/page.ts';
import { ask, bind, bindWatch, Router } from '../../../../../kernel/call/call.ts';
import type { Handler } from '../../../../../kernel/call/call.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import type { Fleet, Machine, Ran } from '../../../contract/documents.ts';
import type { FleetInput } from '../../../contract/inputs.ts';
import { list, logs, read, watch } from '../../../contract/machines.ts';
import { changedOnly } from '../../application/changed.ts';
import { diskOf, memoryOf, thisMacPlace } from '../../application/thismac.ts';
import type { Seen } from '../../application/thismac.ts';

// value: the kind of the one machine of the list no gesture of a machine's life is made on: the Mac the engine runs on.
export const thisMacKind = 'this-mac';

// value: This Mac as `machines.list` answers it on a Mac: running while its engine answers, of its own kind.
export const thisMacListed: Machine = {
    id: thisMac,
    kind: thisMacKind,
    name: thisMac,
    state: 'running',
};

// value: the name the first run gave This Mac, and whether it gave one.
export type Named = (context: Context) => Promise<readonly [string, boolean]>;

// invariant: This Mac is listed with the name its first run gave it as its title, and with none before; its name stays
// invariant: This Mac, the one every call on it is made by (QA-FINAL-B's F3).
async function thisMacTitled(context: Context, named: Named | undefined): Promise<Machine> {
    const [title, given] = (await named?.(context)) ?? ['', false];
    return given ? { ...thisMacListed, title } : thisMacListed;
}

// value: the two reads This Mac's place asks of This Mac, each one the footprint of a Mac already pins: its memory, as
// Activity asks it, and its data volume.
const memoryRead: readonly string[] = [
    'sysctl',
    '-n',
    'hw.memsize',
    'hw.pagesize',
    'vm.page_free_count',
    'vm.page_speculative_count',
    'vm.page_pageable_external_count',
    'vm.page_purgeable_count',
];
const diskRead: readonly string[] = ['df', '-Pk', '/System/Volumes/Data'];

// value: what the machines are listed with, as a fleet holds them: its calls, the names of its own machines, the
// place of one machine, and a command run on one, This Mac's included, when the fleet runs any.
export type Owned = {
    readonly calls: readonly Handler[];
    readonly names: (context: Context) => Promise<readonly string[]>;
    readonly place: (context: Context, machine: string) => Promise<Document>;
    readonly run?:
        | ((context: Context, machine: string, command: readonly string[]) => Promise<Ran>)
        | undefined;
};

// invariant: a read of This Mac that fails, ends other than 0 or says nothing readable is not read; it never fails the
// place.
async function readOf<Read>(
    context: Context,
    run: Owned['run'],
    command: readonly string[],
    parse: (output: string) => Read | undefined,
): Promise<Read | undefined> {
    if (run === undefined) {
        return undefined;
    }
    try {
        const ran = await run(context, thisMac, command);
        return ran.exit === 0 ? parse(ran.output) : undefined;
    } catch {
        return undefined;
    }
}

// invariant: a fleet that could not be listed is said in the sentence of its refusal.
function unlisted(error: unknown): Seen['machines'] {
    return { unread: from(error).mode.when };
}

// invariant: This Mac's place is read when it is asked: the machines of the fleet as `machines.list` answers them, or
// why they were not listed, and This Mac's memory and data volume, each read alone.
async function seenHere(context: Context, asked: Router, owned: Pick<Owned, 'run'>): Promise<Seen> {
    const [machines, memory, disk] = await Promise.all([
        ask(context, asked, list, {}).then(
            (fleet): Seen['machines'] => fleet.machines,
            (error: unknown) => unlisted(error),
        ),
        readOf(context, owned.run, memoryRead, memoryOf),
        readOf(context, owned.run, diskRead, diskOf),
    ]);
    return { disk, machines, memory };
}

// invariant: a watch on a Mac tells what machines.list answers, This Mac first, each time the fleet's own watch tells,
// and only when that differs from what it told last: a host that ticks with nothing changed tells nothing (E2E-FIX-A
// #22). A watch the fleet does not hold is none here either.
function watchedHere(
    asked: Router,
    listing: (context: Context, input: FleetInput) => Promise<Fleet>,
): ReturnType<typeof bindWatch> | undefined {
    const own = asked.handlers.find((one) => one.meta().name === watch.name);
    if (own === undefined) {
        return undefined;
    }
    return bindWatch(watch, async (context, input, each) => {
        const tell = changedOnly(each);
        const after = async (before: Promise<void>): Promise<void> => {
            await before;
            tell(await listing(context, input));
        };
        let told = Promise.resolve();
        await own.invoke(context, JSON.stringify(input), () => {
            told = after(told);
        });
        await told;
    });
}

// value: the names a face lists the machines by, and the machines a face names whatever the fleet answers: This Mac
// on a Mac, none elsewhere.
export type Listed = {
    readonly here: readonly string[];
    readonly listed: (context: Context) => Promise<readonly string[]>;
};

// invariant: on a Mac, This Mac is the first machine of `machines.list` and of the names a face lists, of the kind
// invariant: `this-mac`, and its place, drawn as the demo draws it, offers no gesture of a machine's life (plan
// invariant: amendments 140 (a), 143 (c) and 145 (b), R4 and D3).
// invariant: This Mac is `here`, named by a face beside the fleet's own (amendment 144, GUI-A (2)); every other reader
// invariant: of the names is left as it was. Off a Mac, the fleet is handed as it is and nothing is here.
// invariant: Every machine `machines.list` lists is found by `machines.show` and `machines.logs`: This Mac by its name
// invariant: or by its title, shown running with no page of a machine's life, and with no console, since no machine
// invariant: runs it (E2E-FIX-A #4).
export function listedHere<Held extends Owned>(
    here: { readonly mac?: boolean; readonly named?: Named },
    owned: Held,
): Held & Listed {
    if (here.mac !== true) {
        return { ...owned, here: [], listed: owned.names };
    }
    const asked = new Router();
    asked.list(...owned.calls);
    const isHere = async (context: Context, name: string): Promise<boolean> => {
        if (name === thisMac) {
            return true;
        }
        const [title, given] = (await here.named?.(context)) ?? ['', false];
        return given && title === name;
    };
    const listing = async (context: Context, input: FleetInput): Promise<Fleet> => {
        const fleet = await ask(context, asked, list, input);
        return { machines: [await thisMacTitled(context, here.named), ...fleet.machines] };
    };
    const first = bind(list, listing);
    const watched = watchedHere(asked, listing);
    const shown = bind(read, async (context, input) =>
        (await isHere(context, input.name))
            ? { id: thisMac, name: thisMac, pages: [], state: thisMacListed.state }
            : await ask(context, asked, read, input),
    );
    const logged = bind(logs, async (context, input) =>
        (await isHere(context, input.machine))
            ? { id: thisMac, lines: [], name: thisMac }
            : await ask(context, asked, logs, input),
    );
    const mine = new Map([
        [list.name, first],
        [read.name, shown],
        [logs.name, logged],
        ...(watched === undefined ? [] : [[watch.name, watched] as const]),
    ]);
    return {
        ...owned,
        calls: owned.calls.map((one) => mine.get(one.meta().name) ?? one),
        here: [thisMac],
        listed: async (context) => [thisMac, ...(await owned.names(context))],
        place: async (context, machine) =>
            machine === thisMac
                ? thisMacPlace(await seenHere(context, asked, { run: owned.run }))
                : await owned.place(context, machine),
    };
}
