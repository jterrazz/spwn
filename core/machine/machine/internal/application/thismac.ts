import { thisMac } from '../../../../extension/machine.ts';
import type { Block, Cell, Document, Quantity, Tile } from '../../../../extension/page.ts';
import {
    amount,
    ask,
    asks,
    asksName,
    asksNothing,
    card,
    cards,
    count,
    gigabytes,
    machinePlace,
    measured,
    quantity,
    said,
    text,
    tile,
    tiles,
} from '../../../../extension/page.ts';
import type { Machine } from '../../contract/documents.ts';
import { create, ssh } from '../../contract/machines.ts';

// value: what This Mac's place is folded from: the machines of its fleet, or the sentence that said why they were not
// listed; the memory it has, in bytes; and its data volume, its size and what is used of it, in bytes. A read not made
// is absent.
export type Seen = {
    readonly disk?: undefined | { readonly size: number; readonly used: number };
    readonly machines: readonly Machine[] | { readonly unread: string };
    readonly memory?: number | undefined;
};

// value: the chip of every Mac the engine runs on: it is built for macOS on arm64 alone, so on a Mac it runs on Apple
// silicon.
const chip = 'Apple silicon';

// value: what This Mac's state tile says while its engine answers, and what its place says under its name.
const online = 'Online';
const runs = 'the engine runs here';
const says = `${chip} · ${runs}`;

const notRead = 'not read';
const gibibyte = 1024 * 1024 * 1024;

// value: the data colours the cards of the machines of This Mac take in their order, as the window names them.
const colours = ['blue', 'purple', 'teal', 'indigo', 'pink', 'sky', 'lilac', 'slate'] as const;

// value: the tone of a machine's state on its card: running is well, stopped and unread are plain, any other is under
// way.
function toned(state: string): 'busy' | 'ok' | 'plain' {
    if (state === 'running') {
        return 'ok';
    }
    return state === 'stopped' || state === 'unread' ? 'plain' : 'busy';
}

function figured(state: string): string {
    return state.charAt(0).toUpperCase() + state.slice(1);
}

function whole(bytes: number): number {
    return Math.round(bytes / gibibyte);
}

function sized(bytes: number, of?: number): Quantity {
    return quantity({
        ...(of === undefined ? {} : { of: whole(of) }),
        unit: gigabytes,
        value: whole(bytes),
    });
}

function counted(value: number, things?: string): Quantity {
    return quantity({ ...(things === undefined ? {} : { things }), unit: count, value });
}

function listedOf(seen: Seen): readonly Machine[] | undefined {
    return 'unread' in seen.machines ? undefined : seen.machines;
}

function running(machines: readonly Machine[]): number {
    return machines.filter((one) => one.state === 'running').length;
}

// invariant: a figure of This Mac its read did not give is said "not read", never made up.
function figure(title: string, read: Quantity | undefined, line: string): Tile {
    if (read === undefined) {
        return tile({ line: notRead, reads: said({ figure: '?' }), title });
    }
    return tile({ line, reads: measured({ amount: read }), title });
}

function summary(seen: Seen): Block {
    const listed = listedOf(seen);
    const machines = listed === undefined ? undefined : counted(listed.length);
    const memory = seen.memory === undefined ? undefined : sized(seen.memory);
    const state = tile({ line: runs, reads: said({ figure: online }), title: 'State' });
    const ran = `${String(running(listed ?? []))} running`;
    return tiles({
        tiles: [state, figure('Machines', machines, ran), figure('Memory', memory, 'installed')],
    });
}

function asideOf(seen: Seen): string {
    if ('unread' in seen.machines) {
        return seen.machines.unread;
    }
    return seen.machines.length === 0
        ? 'none yet · New machine makes one'
        : 'click one to enter it';
}

function lineOf(one: Machine): string {
    const at = `${one.id} · on ${thisMac}${one.ephemeral === true ? ' · a throwaway' : ''}`;
    return one.note === undefined ? at : `${at} · ${one.note}`;
}

// invariant: each machine of This Mac is a card nested under it, in its order, coloured by it, in its state, opening
// its place; a fleet that could not be listed is no card and says why, and an empty one says how one is made.
function hosted(seen: Seen): Block {
    const listed = listedOf(seen) ?? [];
    return cards({
        aside: text({ quiet: true, text: asideOf(seen) }),
        cards: listed.map((one, at) =>
            card({
                badge: { text: figured(one.state), tone: toned(one.state) },
                label: one.name,
                line: lineOf(one),
                mark: colours[at % colours.length] ?? 'blue',
                nested: true,
                opens: machinePlace(one.id),
            }),
        ),
        title: `Machines on ${thisMac}`,
    });
}

function factOf(
    label: string,
    read: Quantity | undefined,
): { readonly label: string; readonly value: Cell } {
    const value =
        read === undefined ? text({ quiet: true, text: notRead }) : amount({ amount: read });
    return { label, value };
}

function facts(seen: Seen): Block {
    const listed = listedOf(seen);
    const { disk, memory } = seen;
    return {
        facts: [
            { label: 'Chip', value: text({ quiet: false, text: chip }) },
            factOf('Memory', memory === undefined ? undefined : sized(memory)),
            factOf('Disk', disk === undefined ? undefined : sized(disk.used, disk.size)),
            factOf(
                'Machines',
                listed === undefined ? undefined : counted(running(listed), 'running'),
            ),
        ],
        kind: 'facts',
        title: 'Facts',
    };
}

// invariant: the presenter is pure: This Mac's place, as the approved demo draws it, says nothing what it is handed did
// not give. Its head makes a machine, asking its name as the command line does, and opens a terminal on This Mac; it
// offers no gesture of a machine's life, since This Mac is never started, stopped nor deleted from Spwn. It opens on
// its tiles, then the machines it runs, and closes on its facts.
export function thisMacPlace(seen: Seen): Document {
    const byName = asks({ input: 'name', kind: asksName });
    const nothing = asks({ kind: asksNothing });
    return {
        actions: [
            ask({ asks: byName, call: create.name, label: 'New machine', weight: 'primary' }),
            ask({
                asks: nothing,
                call: ssh.name,
                label: 'Open terminal',
                target: thisMac,
                weight: 'plain',
            }),
        ],
        blocks: [summary(seen), hosted(seen), facts(seen)],
        says,
    };
}

const digits = /^\d+$/u;

// invariant: This Mac's memory is the first line `sysctl -n hw.memsize …` prints, a whole number of bytes above zero;
// anything else is not read.
export function memoryOf(output: string): number | undefined {
    const [first = ''] = output.trim().split('\n');
    const bytes = digits.test(first.trim()) ? Number(first.trim()) : 0;
    return Number.isSafeInteger(bytes) && bytes > 0 ? bytes : undefined;
}

// invariant: This Mac's data volume is the last line `df -Pk` prints after its head: its size and what is free, the
// second and fourth fields, in kibibytes; a size of zero, or more free than it, is not read. What is used is all that is
// not free, as every other page says it, since volumes this one does not count share the disk.
export function diskOf(output: string): Seen['disk'] {
    const lines = output.trim().split('\n');
    const [, size = '', , free = ''] = (lines.at(-1) ?? '').trim().split(/\s+/u);
    if (lines.length < 2 || !digits.test(size) || !digits.test(free)) {
        return undefined;
    }
    const kibibytes = { size: Number(size), used: Number(size) - Number(free) };
    if (kibibytes.size < 1 || kibibytes.used < 0) {
        return undefined;
    }
    return { size: kibibytes.size * 1024, used: kibibytes.used * 1024 };
}
