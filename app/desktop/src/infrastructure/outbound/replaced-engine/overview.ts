import type { Block, Cell, PageDocument, Tile, Tone } from '../../../application/page/document.ts';
import { counted, field, rowed, worded } from './fields.ts';
import { COLOURS } from './navigation.ts';

// value: what the replaced engine calls two of its sections and the desktop names otherwise; any other section is
// value: said by its own name, its first letter raised.
const RENAMED: Readonly<Record<string, string>> = {
    background: 'Automations',
    disk: 'Storage',
    ssh: 'SSH',
};

const TONES: readonly Tone[] = ['bad', 'new', 'ok', 'plain', 'warn'];

// value: the bytes of a gigabyte and of a megabyte, as a disk is sold: in powers of ten.
const GIGABYTE = 1_000_000_000;
const MEGABYTE = 1_000_000;

// value: from this many gigabytes on, a size is said whole; under it, with one decimal.
const WHOLE = 100;

function titled(section: string): string {
    return RENAMED[section] ?? `${section.charAt(0).toUpperCase()}${section.slice(1)}`;
}

function toned(value: unknown): Tone {
    return TONES.find((tone) => tone === value) ?? 'plain';
}

function sized(bytes: number): string {
    const gigabytes = bytes / GIGABYTE;
    if (gigabytes >= WHOLE) {
        return `${Math.round(gigabytes)} GB`;
    }
    return gigabytes >= 1
        ? `${Number(gigabytes.toFixed(1))} GB`
        : `${Math.round(bytes / MEGABYTE)} MB`;
}

// invariant: a part of a line is said with the engine's word, or with its key when it gave no word; its count, its
// invariant: total and its bytes are the engine's numbers. Nothing is added up, compared or judged here.
function parted(part: unknown): string {
    const word = worded(part, 'Word') || worded(part, 'Key').replaceAll('-', ' ');
    const bytes = counted(part, 'Bytes');
    if (bytes > 0) {
        return `${sized(bytes)} ${word}`.trim();
    }
    if (field(part, 'Counted') !== true) {
        return word;
    }
    const total = counted(part, 'Of');
    const count = total > 0 ? `${counted(part, 'N')} of ${total}` : String(counted(part, 'N'));
    return `${count} ${word}`.trim();
}

function tiled(line: unknown): Tile {
    const label = titled(worded(line, 'Section'));
    const unread = worded(line, 'Unread');
    if (unread !== '') {
        return { label, note: unread, value: 'Not read' };
    }
    if (field(line, 'Pending') === true) {
        return { label, note: 'The engine has not read it yet.', value: 'Reading' };
    }
    const [value, ...rest] = rowed(line, 'Parts')
        .map((part) => parted(part))
        .filter((said) => said !== '');
    return { label, note: rest.join(' · '), value: value ?? 'Nothing said' };
}

function needing(summary: unknown): Block[] {
    return rowed(summary, 'Needs')
        .filter((need) => worded(need, 'Upkeep') === 'needs-you')
        .map((need) => ({
            detail: `${titled(worded(need, 'Section'))} · ${worded(need, 'Machine')}`,
            kind: 'notice',
            title: worded(need, 'Text'),
            tone: worded(need, 'Severity') === 'broken' ? 'bad' : 'warn',
        }));
}

function waiting(summary: unknown): Block {
    return {
        columns: ['What', 'Where', 'Machine'],
        kind: 'table',
        none: 'The engine lists nothing that can wait.',
        rows: rowed(summary, 'Needs')
            .filter((need) => worded(need, 'Upkeep') === 'can-wait')
            .map((need) => [
                { kind: 'text', quiet: false, text: worded(need, 'Text') },
                { kind: 'text', quiet: true, text: titled(worded(need, 'Section')) },
                { kind: 'text', quiet: true, text: worded(need, 'Machine') },
            ]),
        title: 'Can wait',
    };
}

// invariant: a row of the fleet is a Mac or a machine as the engine lists it, in the order and under the colour the
// invariant: navigation gives it. Its state is the engine's sentence under the engine's tone; a Mac the engine gives
// invariant: no tone for is said plainly.
function fleet(listed: unknown): Cell[][] {
    const rows: Cell[][] = [];
    let machines = 0;
    for (const mac of rowed(field(listed, 'All'), 'Macs')) {
        const unseen = field(mac, 'Unseen');
        rows.push([
            {
                kind: 'named',
                label: field(mac, 'ThisMac') === true ? 'This Mac' : worded(mac, 'Name'),
                mark: 'mac',
                nested: false,
            },
            { kind: 'text', quiet: true, text: worded(field(mac, 'Hardware'), 'Chip') },
            { kind: 'badge', text: worded(mac, 'Sentence'), tone: toned(field(unseen, 'Tone')) },
            { kind: 'text', quiet: true, text: worded(unseen, 'Line') },
        ]);
        for (const machine of rowed(mac, 'VMs')) {
            const head = field(machine, 'Head');
            rows.push([
                {
                    kind: 'named',
                    label: worded(machine, 'Name'),
                    mark: COLOURS[machines % COLOURS.length] ?? COLOURS[0],
                    nested: true,
                },
                {
                    kind: 'text',
                    quiet: true,
                    text: [worded(machine, 'Kind'), worded(machine, 'Image')]
                        .filter((said) => said !== '')
                        .join(' · '),
                },
                { kind: 'badge', text: worded(head, 'Sentence'), tone: toned(field(head, 'Tone')) },
                { kind: 'text', quiet: true, text: worded(head, 'Line') },
            ]);
            machines += 1;
        }
    }
    return rows;
}

/**
 * The page that opens the Machine space, from two answers of the replaced engine: what it says of this Mac, and
 * the Macs and machines it lists, or `unlisted`, the sentence said in their place while it has not read them.
 * `stale` is what the engine said when it could not read this Mac again, the answer shown being the one before.
 */
export function overviewOf(
    out: unknown,
    listed: unknown,
    unlisted: string | undefined,
    stale: string | undefined,
): PageDocument {
    const summary = field(out, 'Summary');
    const verdict = field(summary, 'Verdict');
    const kept: Block[] =
        stale === undefined
            ? []
            : [
                  {
                      detail: `What is shown was read before. The engine said: ${stale}`,
                      kind: 'notice',
                      title: 'The engine could not read this again',
                      tone: 'warn',
                  },
              ];
    return {
        blocks: [
            ...kept,
            ...needing(summary),
            { kind: 'tiles', tiles: rowed(summary, 'Lines').map((line) => tiled(line)) },
            {
                columns: ['Machine', 'Kind', 'State', ''],
                kind: 'table',
                none: unlisted ?? 'The engine lists no Mac.',
                rows: unlisted === undefined ? fleet(listed) : [],
                title: 'Fleet',
            },
            waiting(summary),
        ],
        says: [worded(verdict, 'Sentence'), worded(verdict, 'Line')]
            .filter((said) => said !== '')
            .join(' '),
    };
}
