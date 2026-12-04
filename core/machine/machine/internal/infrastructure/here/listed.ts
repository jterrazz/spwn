import { thisMac } from '../../../../../extension/machine.ts';
import type { Document } from '../../../../../extension/page.ts';
import { ask, bind, Router } from '../../../../../kernel/call/call.ts';
import type { Handler } from '../../../../../kernel/call/call.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Machine } from '../../../contract/documents.ts';
import { list } from '../../../contract/machines.ts';

// value: the kind of the one machine of the list no gesture of a machine's life is made on: the Mac the engine runs on.
export const thisMacKind = 'this-mac';

// value: This Mac as `machines.list` answers it on a Mac: running while its engine answers, of its own kind.
export const thisMacListed: Machine = { kind: thisMacKind, name: thisMac, state: 'running' };

// value: the place of This Mac: what it is, and no gesture, since it is never started, stopped nor deleted from Spwn.
export const thisMacPlace: Document = {
    actions: [],
    blocks: [
        {
            kind: 'facts',
            facts: [
                { label: 'Name', value: { kind: 'text', quiet: false, text: thisMac } },
                {
                    label: 'Kind',
                    value: { kind: 'text', quiet: false, text: 'The Mac Spwn runs on' },
                },
            ],
            title: 'Machine',
        },
    ],
    says: `${thisMac} · the Mac Spwn runs on`,
};

// value: what the machines are listed with, as a fleet holds them: its calls, the names of its own machines, the
// refusal of a home whose machines are not the engine's own, and the place of one machine.
export type Owned = {
    readonly calls: readonly Handler[];
    readonly marked: (context: Context) => Promise<void>;
    readonly names: (context: Context) => Promise<readonly string[]>;
    readonly place: (context: Context, machine: string) => Promise<Document>;
};

// value: the same, with the names a face lists the machines by.
export type Listed = Omit<Owned, 'marked'> & {
    readonly listed: (context: Context) => Promise<readonly string[]>;
};

// invariant: on a Mac, This Mac is the first machine of `machines.list` and of the names a face lists, of the kind
// invariant: `this-mac`, and its place offers no gesture of a machine's life (plan amendments 140 (a) and 143 (c), R4).
// invariant: There the names a face lists refuse, as `machines.list` does, in a home whose machines are not its own,
// invariant: so the window says why and never draws an empty fleet (R7); every other reader of the names is left as it
// invariant: was. Off a Mac, the fleet is handed as it is.
export function listedHere(here: { readonly mac?: boolean }, owned: Owned): Listed {
    if (here.mac !== true) {
        return { calls: owned.calls, listed: owned.names, names: owned.names, place: owned.place };
    }
    const names = async (context: Context): Promise<readonly string[]> => {
        await owned.marked(context);
        return [thisMac, ...(await owned.names(context))];
    };
    const asked = new Router();
    asked.list(...owned.calls);
    const first = bind(list, async (context, input) => {
        const fleet = await ask(context, asked, list, input);
        return { machines: [thisMacListed, ...fleet.machines] };
    });
    return {
        calls: owned.calls.map((one) => (one.meta().name === list.name ? first : one)),
        listed: names,
        names: owned.names,
        place: async (context, machine) =>
            machine === thisMac
                ? await Promise.resolve(thisMacPlace)
                : await owned.place(context, machine),
    };
}
