import { applies } from '../../../../extension/adapter.ts';
import { machineSpace } from '../../../../extension/extension.ts';
import type { Extension } from '../../../../extension/extension.ts';
import { thisMac } from '../../../../extension/machine.ts';
import type { Block, Document } from '../../../../extension/page.ts';
import {
    ask,
    asks,
    asksNothing,
    bad,
    badge,
    card,
    cards,
    count,
    measured,
    notice,
    ok,
    pressed,
    quantity,
    said,
    switcher,
    table,
    text,
    tile,
    warn,
} from '../../../../extension/page.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import { kept } from '../../../../kernel/secret/screen.ts';
import type { Need } from '../../../findings/contract/findings.ts';
import { off, on } from '../../contract/switches.ts';
import type { Told } from './active.ts';
import type { Known } from './facts.ts';
import type { Fleet } from './spaces.ts';
import type { Switches } from './switches.ts';

// value: the call `needs fix` runs, by the id of a need, as the Overview offers it.
const fix = 'needs.fix';

// value: one extension a switch turns on a machine, as its home draws it: its name, its title and icon, the line said
// of it, and whether it is on there now, none when that could not be read.
export type Turnable = {
    readonly icon: string;
    readonly line: string;
    readonly name: string;
    readonly on: boolean | undefined;
    readonly title: string;
};

// value: what the home of a machine is read with beside its place: what it needs of its owner, or why that was not
// read (it is stopped, or the read was refused); and each extension a switch turns on it.
export type Around = {
    readonly extensions: readonly Turnable[];
    readonly needs: readonly Need[] | { readonly unread: string };
};

function needed(need: Need): Block {
    return notice({
        ...(fixable(need) ? { action: fixing(need) } : {}),
        detail: kept(need.repair),
        title: kept(need.says),
        tone: need.tone === 'bad' ? bad : warn,
    });
}

function fixable(need: Need): boolean {
    return need.fix !== undefined && need.from === thisMac;
}

function fixing(need: Need): ReturnType<typeof ask> {
    return ask({
        asks: asks({ kind: asksNothing }),
        call: fix,
        label: 'Fix',
        target: need.id,
        weight: 'plain',
    });
}

function readOf(needs: Around['needs']): readonly Need[] | undefined {
    return 'unread' in needs ? undefined : needs;
}

// value: the first row of This Mac's Health, true by construction: the engine reading it answers there.
const answering = [
    badge({ text: 'Engine running', tone: ok }),
    text({ quiet: true, text: 'answers on this Mac' }),
    text({ quiet: true, text: '' }),
];

function health(machine: string, needs: Around['needs']): Block {
    return table({
        columns: ['Check', 'What was read', ''],
        none: 'unread' in needs ? needs.unread : `Nothing needs you on ${machine}.`,
        rows: [
            ...(machine === thisMac ? [answering] : []),
            ...(readOf(needs) ?? []).map((need) => [
                badge({ text: kept(need.says), tone: need.tone === 'bad' ? bad : warn }),
                text({ quiet: true, text: kept(need.repair) }),
                fixable(need) ? pressed({ action: fixing(need) }) : text({ quiet: true, text: '' }),
            ]),
        ],
        title: 'Health',
    });
}

// invariant: a switch's press turns its extension the other way on this machine alone, by the call the command line
// names for it (`extensions on`, `extensions off`), which asks no word. One whose switch could not be read is drawn with
// no switch, never as on.
function turning(
    machine: string,
    one: Turnable & { readonly on: boolean },
): ReturnType<typeof ask> {
    const nothing = asks({ kind: asksNothing });
    return ask({
        arguments: { machine },
        asks: nothing,
        call: one.on ? off.name : on.name,
        label: one.on ? 'Turn off' : 'Turn on',
        target: one.name,
        weight: 'plain',
    });
}

function switched(machine: string, extensions: readonly Turnable[]): Block {
    const turnedOn = extensions.filter((one) => one.on === true).length;
    const unread = extensions.filter((one) => one.on === undefined).length;
    return cards({
        aside: text({
            quiet: true,
            text: `${String(turnedOn)} of ${String(extensions.length)} on${unread === 0 ? '' : ` · ${String(unread)} not read`} · off leaves its navigation`,
        }),
        cards: extensions.map((one) => {
            const { on: standing } = one;
            if (standing === undefined) {
                return card({ label: one.title, line: 'on or off: not read', mark: one.icon });
            }
            const press = turning(machine, { ...one, on: standing });
            return card({
                label: one.title,
                line: standing ? one.line : `off · ${one.line}`,
                mark: one.icon,
                switch: switcher({ on: standing, press }),
            });
        }),
        title: 'Extensions',
    });
}

function needsTile(around: Around['needs']): ReturnType<typeof tile> {
    const needs = readOf(around);
    if (needs === undefined) {
        return tile({ line: 'not read', reads: said({ figure: '?' }), title: 'Needs you' });
    }
    return tile({
        line: needs.length === 0 ? 'nothing' : 'see Health below',
        reads: measured({ amount: quantity({ unit: count, value: needs.length }) }),
        title: 'Needs you',
    });
}

// invariant: the home of a machine is its place as its space folded it, with what the engine alone knows laid in as
// the approved demo draws it (plan amendment 145 (a), D8 and D9): the first thing it needs as a notice above all, a
// tile "Needs you" after the place's own, then the table Health, one row per need, then the extensions a switch turns
// on it, each a card with its switch, then the rest of the place. It says nothing what it was handed did not give.
// This Mac's home (plan amendment 145 (b), D3) keeps the cards of the machines it runs under its tiles and opens its
// Health on the engine that answers there; it draws the switches of its extensions as a machine of the fleet does
// (plan amendment 158, X).
export function placed(machine: string, place: Document, around: Around): Document {
    const [first, ...after] = place.blocks;
    const hosted = after.findIndex((block) => block.kind !== 'cards');
    const own = hosted === -1 ? after : after.slice(0, hosted);
    const rest = after.slice(own.length);
    const switches = around.extensions;
    const opening: Block[] =
        first?.kind === 'tiles'
            ? [{ ...first, tiles: [...first.tiles, needsTile(around.needs)] }]
            : [
                  { kind: 'tiles', tiles: [needsTile(around.needs)] },
                  ...(first === undefined ? [] : [first]),
              ];
    const [need] = readOf(around.needs) ?? [];
    return {
        ...place,
        blocks: [
            ...(need === undefined ? [] : [needed(need)]),
            ...opening,
            ...own,
            health(machine, around.needs),
            ...(switches.length === 0 ? [] : [switched(machine, switches)]),
            ...rest,
        ],
    };
}

// value: what the home of a machine is read with: its place, what it needs, whether it is stopped, the extensions the
// program listed, and whether each is on for it.
export type Homed = {
    readonly extensions: readonly Extension[];
    readonly needs: (context: Context, machine: string) => Promise<readonly Need[]>;
    readonly place: ((context: Context, machine: string) => Promise<Document>) | undefined;
    readonly stopped: (context: Context, machine: string) => Promise<boolean>;
    readonly told: Told;
    readonly turnedOn: (context: Context, machine: string, name: string) => Promise<boolean>;
};

// invariant: a switch is drawn only for an extension of the Machine space with a page that applies to the machine, as
// its facts resolve the extension's adapters: the ones a navigation lists there.
async function turnable(
    given: Homed,
    context: Context,
    extension: Extension,
    machine: string,
): Promise<boolean> {
    if (extension.space !== machineSpace || (extension.pages ?? []).length === 0) {
        return false;
    }
    return (
        extension.adapters === undefined || applies(extension, await given.told(context, machine))
    );
}

async function needsOf(given: Homed, context: Context, machine: string): Promise<Around['needs']> {
    if (await given.stopped(context, machine)) {
        return { unread: `Nothing is read on ${machine} while it is stopped.` };
    }
    return await given
        .needs(context, machine)
        .then((needs) => needs)
        .catch((error: unknown) => ({ unread: kept(from(error).mode.when) }));
}

// invariant: the home is read where the space gives a place, and nowhere else; what a machine needs is read only while
// it is not stopped, and a refusal of the needs is said in the table Health, in its words, and never fails the home.
export function homeOf(
    given: Homed,
): ((context: Context, machine: string) => Promise<Document>) | undefined {
    const { place } = given;
    if (place === undefined) {
        return undefined;
    }
    return async (context, machine) => {
        const document = await place(context, machine);
        const needs = await needsOf(given, context, machine);
        const extensions: Turnable[] = [];
        for (const extension of given.extensions) {
            if (await turnable(given, context, extension, machine)) {
                const [shown] = extension.pages ?? [];
                extensions.push({
                    icon: shown?.icon ?? 'grid',
                    line: extension.summary,
                    name: extension.name,
                    on: await given
                        .turnedOn(context, machine, extension.name)
                        .catch(() => undefined),
                    title: shown?.title ?? extension.name,
                });
            }
        }
        return placed(machine, document, {
            extensions: extensions.toSorted((one, other) => one.title.localeCompare(other.title)),
            needs,
        });
    };
}

// invariant: the home is read over the fleet as it stands when it is read, the space composed after the engine; a
// machine is stopped only when the space says so, and a space that cannot say leaves it read.
export function homedOver(
    extensions: readonly Extension[],
    needs: Homed['needs'],
    fleet: () => Pick<Fleet, 'place' | 'stopped'>,
    turned: {
        readonly known: Pick<Known, 'of' | 'stopped'>;
        readonly switches: Pick<Switches, 'turnedOn'>;
    },
): Homed['place'] {
    const { known, switches } = turned;
    return homeOf({
        extensions,
        needs,
        place: fleet().place,
        stopped: async (context, machine) => {
            const stopped = await (
                fleet().stopped?.(context, machine) ?? Promise.resolve(false)
            ).catch(() => false);
            if (stopped) {
                known.stopped(machine);
            }
            return stopped;
        },
        told: async (context, machine) => await known.of(context, machine),
        turnedOn: async (context, machine, name) => await switches.turnedOn(context, machine, name),
    });
}
