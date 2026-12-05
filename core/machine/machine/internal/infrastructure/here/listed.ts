import { thisMac } from '../../../../../extension/machine.ts';
import type { Document } from '../../../../../extension/page.ts';
import { ask, bind, Router } from '../../../../../kernel/call/call.ts';
import type { Handler } from '../../../../../kernel/call/call.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import type { Machine, Ran } from '../../../contract/documents.ts';
import { list } from '../../../contract/machines.ts';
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
// refusal of a home whose machines are not the engine's own, the place of one machine, and a command run on one, This
// Mac's included, when the fleet runs any.
export type Owned = {
    readonly calls: readonly Handler[];
    readonly marked: (context: Context) => Promise<void>;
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

// invariant: a fleet that could not be listed is said in the sentence that says what to do: the marker's, when the home
// holds none, else the refusal's own.
async function unlisted(
    context: Context,
    marked: Owned['marked'],
    error: unknown,
): Promise<Seen['machines']> {
    return await marked(context).then(
        () => ({ unread: from(error).mode.when }),
        (error_: unknown) => ({ unread: from(error_).mode.when }),
    );
}

// invariant: This Mac's place is read when it is asked: the machines of the fleet as `machines.list` answers them, or
// why they were not listed, and This Mac's memory and data volume, each read alone.
async function seenHere(
    context: Context,
    asked: Router,
    owned: Pick<Owned, 'marked' | 'run'>,
): Promise<Seen> {
    const [machines, memory, disk] = await Promise.all([
        ask(context, asked, list, {}).then(
            (fleet): Seen['machines'] => fleet.machines,
            async (error: unknown) => await unlisted(context, owned.marked, error),
        ),
        readOf(context, owned.run, memoryRead, memoryOf),
        readOf(context, owned.run, diskRead, diskOf),
    ]);
    return { disk, machines, memory };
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
// invariant: There the names a face lists refuse, as `machines.list` does, in a home whose machines are not its own,
// invariant: so the window says why and never draws an empty fleet (R7), while This Mac is `here`, named by a face
// invariant: marked or not, beside that refusal (amendment 144, GUI-A (2)); every other reader of the names is left as
// invariant: it was. Off a Mac, the fleet is handed as it is and nothing is here.
export function listedHere<Held extends Omit<Owned, 'marked'>>(
    here: { readonly mac?: boolean; readonly named?: Named },
    marked: Owned['marked'],
    owned: Held,
): Held & Listed {
    if (here.mac !== true) {
        return { ...owned, here: [], listed: owned.names };
    }
    const asked = new Router();
    asked.list(...owned.calls);
    const first = bind(list, async (context, input) => {
        const fleet = await ask(context, asked, list, input);
        return { machines: [await thisMacTitled(context, here.named), ...fleet.machines] };
    });
    return {
        ...owned,
        calls: owned.calls.map((one) => (one.meta().name === list.name ? first : one)),
        here: [thisMac],
        listed: async (context) => {
            await marked(context);
            return [thisMac, ...(await owned.names(context))];
        },
        place: async (context, machine) =>
            machine === thisMac
                ? thisMacPlace(await seenHere(context, asked, { marked, run: owned.run }))
                : await owned.place(context, machine),
    };
}
