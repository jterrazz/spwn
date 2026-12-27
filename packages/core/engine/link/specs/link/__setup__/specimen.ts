import { bind } from '../../../../../kernel/call/call.ts';
import type { Handler, Reads } from '../../../../../kernel/call/call.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import type { Wired } from '../../../../../kernel/schema/schema.ts';
import type { Row } from '../../../../device/contract/device.ts';
import { admittedFor } from '../../../../device/contract/presented.ts';

// value: what a note answers in build A, and in a build where the notes are described otherwise; the shelf, the
// grant of the guard, the weather, each the same; and the way a build answers who asked: the name this Mac's book gave
// the device, and nothing it said.
export const note = wire.document('Note', { text: wire.text() });
export const altered = wire.document('Altered', { pinned: wire.bool(), text: wire.text() });
const shelf = wire.document('Shelf', { notes: wire.list(note) });
const shelfAltered = wire.document('ShelfAltered', { notes: wire.list(altered) });
const grant = wire.document('Grant', { granted: wire.bool() });
const grantAltered = wire.document('GrantAltered', { granted: wire.text() });
const weather = wire.document('Weather', { sky: wire.text() });
const weatherAltered = wire.document('WeatherAltered', { sky: wire.text(), wind: wire.number() });
const asker = wire.document('Asker', { device: wire.text() });

// value: what a call of the specimen reads: nothing.
export const noInput = {} as const;

// value: any document, as Go's `json.RawMessage` reads one.
export const anything = wire.any();

// value: the one guard of the specimen; a program's guards are the engine's to name.
export const guards = ['vault'];

// value: the document the lying build answers its notes with, whatever shape it announced.
export type Lie = { readonly out: unknown };

// value: how build B departs from build A: a family described otherwise, a family it does not have, or a family whose
// mark it announces as A's while it answers otherwise: the mark that lies. A build may also answer calls of a brick
// composed beside it, as an engine answers its own, tell that brick what a device tried, as an engine does, and hear
// what broke at its door, have a device key that signs under another line than the one it said, or wait less for a call
// told to stop.
export type Option = {
    readonly adds?: readonly Handler[];
    readonly alters?: string;
    readonly broke?: (error: Error) => void;
    readonly lacks?: string;
    readonly lieWith?: Lie;
    readonly lies?: string;
    readonly patience?: number;
    readonly swaps?: string;
    readonly tells?: (context: Context, device: Row) => void;
};

// value: what ran: the name of each call whose handler a far Mac reached.
export type Ran = {
    readonly add: (name: string) => void;
    readonly names: () => readonly string[];
};

export function newRan(): Ran {
    const reached: string[] = [];
    return {
        add: (name) => {
            reached.push(name);
        },
        names: () => [...reached],
    };
}

type Specimen<Out> = {
    readonly answers: Wired<Out>;
    readonly far: boolean;
    readonly name: string;
    readonly out: Out;
};

function bound<Out>(ran: Ran, specimen: Specimen<Out>): Handler {
    const { answers, far, name, out } = specimen;
    const declared: Reads<typeof noInput, Out> = {
        answers,
        errors: [],
        example: name.replace('.', ' '),
        far,
        inputs: noInput,
        mark: 'reads',
        name,
        summary: `The specimen's ${name}.`,
    };
    return bind(declared, async () => {
        ran.add(name);
        return await Promise.resolve(out);
    });
}

function whoami(ran: Ran): Handler {
    const declared: Reads<typeof noInput, { readonly device: string }> = {
        answers: asker,
        errors: [],
        example: 'whoami read',
        far: true,
        inputs: noInput,
        mark: 'reads',
        name: 'whoami.read',
        summary: 'Say who asked.',
    };
    return bind(declared, async (context) => {
        ran.add('whoami.read');
        return await Promise.resolve({ device: admittedFor(context)?.name ?? '' });
    });
}

function notes(ran: Ran, otherwise: boolean, lied?: Lie): readonly Handler[] {
    const list = shelved(ran, otherwise);
    return lied === undefined
        ? list
        : [
              bound(ran, { answers: anything, far: true, name: 'notes.read', out: lied.out }),
              ...list.slice(1),
          ];
}

function shelved(ran: Ran, otherwise: boolean): readonly Handler[] {
    return otherwise
        ? [
              bound(ran, {
                  answers: altered,
                  far: true,
                  name: 'notes.read',
                  out: { pinned: true, text: 'milk' },
              }),
              bound(ran, {
                  answers: shelfAltered,
                  far: true,
                  name: 'shelves.read',
                  out: { notes: [{ pinned: false, text: 'milk' }] },
              }),
          ]
        : [
              bound(ran, { answers: note, far: true, name: 'notes.read', out: { text: 'milk' } }),
              bound(ran, {
                  answers: shelf,
                  far: true,
                  name: 'shelves.read',
                  out: { notes: [{ text: 'milk' }] },
              }),
          ];
}

function weatherOf(ran: Ran, otherwise: boolean): Handler {
    return otherwise
        ? bound(ran, {
              answers: weatherAltered,
              far: true,
              name: 'weather.read',
              out: { sky: 'rain', wind: 4 },
          })
        : bound(ran, {
              answers: weather,
              far: true,
              name: 'weather.read',
              out: { sky: 'clear' },
          });
}

function vaultOf(ran: Ran, otherwise: boolean): Handler {
    return otherwise
        ? bound(ran, {
              answers: grantAltered,
              far: true,
              name: 'vault.read',
              out: { granted: 'yes' },
          })
        : bound(ran, { answers: grant, far: true, name: 'vault.read', out: { granted: true } });
}

// value: the calls of one build of the specimen: notes, a shelf of notes that needs them, the weather that needs
// nothing, the guard `vault`, who asked, and a call of this Mac alone; each departure of B from A by the option. The
// first list answers, the second is described.
export function calls(
    ran: Ran,
    options: readonly Option[],
): readonly [calls: readonly Handler[], described: readonly Handler[]] {
    const says = (key: 'alters' | 'lacks' | 'lies', family: string): boolean =>
        options.some((one) => one[key] === family);
    const build = (answering: boolean): readonly Handler[] => {
        const out: Handler[] = [];
        if (!says('lacks', 'notes')) {
            const lying = answering && says('lies', 'notes');
            const lied = lying
                ? options.find((one) => one.lieWith !== undefined)?.lieWith
                : undefined;
            out.push(...notes(ran, says('alters', 'notes') || lying, lied));
        }
        if (!says('lacks', 'weather')) {
            out.push(
                weatherOf(ran, says('alters', 'weather') || (answering && says('lies', 'weather'))),
            );
        }
        out.push(
            vaultOf(ran, says('alters', 'vault')),
            whoami(ran),
            bound(ran, { answers: note, far: false, name: 'notes.reset', out: { text: '' } }),
            ...options.flatMap((one) => one.adds ?? []),
        );
        return out;
    };
    return [build(true), build(false)];
}
