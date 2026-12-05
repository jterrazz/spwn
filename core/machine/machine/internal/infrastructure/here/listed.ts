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

// value: the names a face lists the machines by, and the machines a face names whatever the fleet answers: This Mac
// on a Mac, none elsewhere.
export type Listed = {
    readonly here: readonly string[];
    readonly listed: (context: Context) => Promise<readonly string[]>;
};

// invariant: on a Mac, This Mac is the first machine of `machines.list` and of the names a face lists, of the kind
// invariant: `this-mac`, and its place offers no gesture of a machine's life (plan amendments 140 (a) and 143 (c), R4).
// invariant: There the names a face lists refuse, as `machines.list` does, in a home whose machines are not its own,
// invariant: so the window says why and never draws an empty fleet (R7), while This Mac is `here`, named by a face
// invariant: marked or not, beside that refusal (amendment 144, GUI-A (2)); every other reader of the names is left as
// invariant: it was. Off a Mac, the fleet is handed as it is and nothing is here.
export function listedHere<Held extends Omit<Owned, 'marked'>>(
    here: { readonly mac?: boolean },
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
        return { machines: [thisMacListed, ...fleet.machines] };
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
                ? await Promise.resolve(thisMacPlace)
                : await owned.place(context, machine),
    };
}
