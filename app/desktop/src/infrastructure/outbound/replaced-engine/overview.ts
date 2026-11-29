import type { Block, Brief, Cell, PageDocument, Tile } from '@spwn/extension';

import { counted, field, rowed, worded } from './fields.ts';
import { fleet } from './fleet.ts';

// value: what the replaced engine calls two of its sections and the desktop names otherwise; any other section is
// value: said by its own name, its first letter raised.
const RENAMED: Readonly<Record<string, string>> = {
    background: 'Automations',
    disk: 'Storage',
    ssh: 'SSH',
};

// value: the replaced engine does not say which of its lines carries a figure, so two values do: the section whose
// value: line leads with a size, and the measures a line can word. Every other line is a brief under the figures.
const SIZES = 'disk';
const MEASURED = new Set(['cpu', 'memory']);

// value: a measure as the replaced engine words it, "memory 12.4 of 16 GB": its name, its figure, then its unit.
const MEASURE = /^(?<name>[a-z]+) (?<figure>\d+(?:\.\d+)?) ?(?<unit>.*)$/u;

// value: the bytes of a gigabyte and of a megabyte, as a disk is sold: in powers of ten.
const GIGABYTE = 1_000_000_000;
const MEGABYTE = 1_000_000;

// value: from this many gigabytes on, a size is said whole; under it, with one decimal.
const WHOLE = 100;

const UNREAD = 'Not read';

function titled(section: string): string {
    return RENAMED[section] ?? `${section.charAt(0).toUpperCase()}${section.slice(1)}`;
}

function unread(title: string, why: string): Tile {
    return tiled(title, undefined, UNREAD, why);
}

// invariant: this engine gives its figures inside its sentences: a tile reads its words, never a number formed here.
function tiled(title: string, figure: string | undefined, words: string, line: string): Tile {
    return {
        line,
        reads: { kind: 'said', words, ...(figure === undefined ? {} : { figure }) },
        title,
    };
}

// invariant: a size is the one thing formed from a number of the engine: its bytes, said in gigabytes or megabytes.
function sized(bytes: number): { readonly figure: string; readonly unit: string } {
    const gigabytes = bytes / GIGABYTE;
    if (gigabytes >= WHOLE) {
        return { figure: String(Math.round(gigabytes)), unit: 'GB' };
    }
    return gigabytes >= 1
        ? { figure: String(Number(gigabytes.toFixed(1))), unit: 'GB' }
        : { figure: String(Math.round(bytes / MEGABYTE)), unit: 'MB' };
}

// invariant: a part is said as the engine gave it: its word, or its key as it is when it gave no word, behind its
// invariant: count, its total or its size. Zero bytes is how the replaced engine gives no size: in a line of sizes
// invariant: such a part is not read and says so, and in any other line its word stands alone. A part the engine
// invariant: marks counted and gives no count for is not read either. Nothing is added up, compared or judged.
function parted(part: unknown, sizes: boolean): string {
    const word = worded(part, 'Word') || worded(part, 'Key');
    const bytes = counted(part, 'Bytes');
    if (bytes !== undefined && bytes > 0) {
        const size = sized(bytes);
        return `${size.figure} ${size.unit} ${word}`.trim();
    }
    if (field(part, 'Counted') !== true) {
        return sizes ? `${word}: ${UNREAD}, the engine gave no size`.trim() : word;
    }
    const count = counted(part, 'N');
    if (count === undefined) {
        return `${word}: ${UNREAD}, the engine gave no count`.trim();
    }
    const total = counted(part, 'Of');
    return `${total !== undefined && total > 0 ? `${count} of ${total}` : count} ${word}`.trim();
}

function refusal(line: unknown): string | undefined {
    const why = worded(line, 'Unread');
    if (why !== '') {
        return `The engine said: ${why}`;
    }
    return field(line, 'Pending') === true ? 'The engine has not read it yet.' : undefined;
}

function measured(part: unknown): Record<string, string> | undefined {
    const groups = MEASURE.exec(worded(part, 'Word'))?.groups;
    return groups !== undefined && MEASURED.has(groups.name ?? '') ? groups : undefined;
}

function measuring(line: unknown): boolean {
    return rowed(line, 'Parts').some((part) => measured(part) !== undefined);
}

// invariant: a measure is cut out of the words the engine says it with, and nothing of it is computed: its figure
// invariant: and its unit are the engine's own letters. A measure no line of the engine words is not read, and says
// invariant: that the engine gave none.
function measure(summary: unknown, name: string, title: string): Tile {
    const cut = rowed(summary, 'Lines')
        .flatMap((line) => rowed(line, 'Parts'))
        .map((part) => measured(part))
        .find((groups) => groups?.name === name);
    const figure = cut?.figure;
    return figure === undefined
        ? unread(title, `The engine gave no ${title} figure.`)
        : tiled(title, figure, cut?.unit ?? '', '');
}

// invariant: the machines running are counted from the rows the engine lists, each marked running or not by the
// invariant: engine: the one count the desktop makes. With no row listed, it is not read.
function running(summary: unknown): Tile {
    const title = 'Running';
    const machines = field(summary, 'VMs');
    if (!Array.isArray(machines)) {
        return unread(title, 'The engine listed no machine of this Mac.');
    }
    return tiled(
        title,
        String(machines.filter((machine) => field(machine, 'Running') === true).length),
        `of ${machines.length} machines`,
        '',
    );
}

function sizing(summary: unknown): Tile {
    const title = 'Disk';
    const line = rowed(summary, 'Lines').find((each) => worded(each, 'Section') === SIZES);
    const why = line === undefined ? 'The engine gave no such line.' : refusal(line);
    if (why !== undefined) {
        return unread(title, why);
    }
    const [first, ...rest] = rowed(line, 'Parts');
    const bytes = counted(first, 'Bytes');
    if (bytes === undefined || bytes <= 0) {
        return unread(title, 'The engine gave no size.');
    }
    const size = sized(bytes);
    return tiled(
        title,
        size.figure,
        `${size.unit} ${worded(first, 'Word')}`.trim(),
        rest.map((part) => parted(part, true)).join(' · '),
    );
}

// invariant: which lines of the engine are figures is this list, until the engine's lines carry a figure: the page
// invariant: draws whatever tiles its document holds.
const FIGURES: readonly ((summary: unknown) => Tile)[] = [
    running,
    (summary) => measure(summary, 'cpu', 'CPU'),
    (summary) => measure(summary, 'memory', 'Memory'),
    sizing,
];

// invariant: every line of the engine that is not a figure is one brief: its section, then all the engine said of
// invariant: it, or that it was not read and why.
function briefs(summary: unknown): Block {
    const lines = rowed(summary, 'Lines').filter(
        (line) => worded(line, 'Section') !== SIZES && !measuring(line),
    );
    return {
        briefs: lines.map((line): Brief => {
            const why = refusal(line);
            const said = rowed(line, 'Parts')
                .map((part) => parted(part, false))
                .filter((words) => words !== '')
                .join(' · ');
            return {
                says: why === undefined ? said || 'The engine said nothing.' : `${UNREAD}. ${why}`,
                title: titled(worded(line, 'Section')),
            };
        }),
        kind: 'briefs',
        none: 'The engine said nothing else of this Mac.',
    };
}

// invariant: of a stopped engine no figure and no line of its summary is drawn: one sentence stands in their place,
// invariant: and says what is not read and when it is again. That the engine is stopped is the head's to say.
function summed(summary: unknown, stopped: boolean): Block[] {
    return stopped
        ? [
              {
                  briefs: [],
                  kind: 'briefs',
                  none: `${UNREAD}: the figures of this Mac and the rest of its summary. They return when the engine starts.`,
              },
          ]
        : [{ kind: 'tiles', tiles: FIGURES.map((figure) => figure(summary)) }, briefs(summary)];
}

// invariant: a need is the engine's sentence under the engine's severity. Its fix is a call this desktop does not
// invariant: make, and the notice says so. The need that the engine is stopped is the verdict itself, said in the
// invariant: head of the page, so it is not said again as a need.
function needing(summary: unknown, stopped: boolean): Block[] {
    return rowed(summary, 'Needs')
        .filter((need) => worded(need, 'Upkeep') === 'needs-you')
        .filter((need) => !(stopped && worded(need, 'Subject') === 'engine'))
        .map((need) => ({
            detail: `${titled(worded(need, 'Section'))} · ${worded(need, 'Machine')} · Nothing here acts on it yet.`,
            kind: 'notice',
            title: worded(need, 'Text'),
            tone: worded(need, 'Severity') === 'broken' ? 'bad' : 'warn',
        }));
}

// invariant: a running engine that lists nothing that can wait says so. A stopped one is not said to list nothing:
// invariant: with no row, its table is not drawn.
function waiting(summary: unknown, stopped: boolean): Block[] {
    const rows = rowed(summary, 'Needs')
        .filter((need) => worded(need, 'Upkeep') === 'can-wait')
        .map((need): Cell[] => [
            { kind: 'text', quiet: false, text: worded(need, 'Text') },
            { kind: 'text', quiet: true, text: titled(worded(need, 'Section')) },
            { kind: 'text', quiet: true, text: worded(need, 'Machine') },
        ]);
    return stopped && rows.length === 0
        ? []
        : [
              {
                  columns: ['What', 'Where', 'Machine'],
                  kind: 'table',
                  none: 'The engine lists nothing that can wait.',
                  rows,
                  title: 'Can wait',
              },
          ];
}

/** The instant the replaced engine read what it says of this Mac, as it wrote it, when it gave one. */
export function readAt(out: unknown): string | undefined {
    return worded(field(out, 'Summary'), 'Read') || undefined;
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
    const stopped = worded(summary, 'Engine') === 'stopped';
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
            ...needing(summary, stopped),
            ...summed(summary, stopped),
            {
                columns: ['Machine', 'Kind', 'State', ''],
                kind: 'table',
                none: unlisted ?? 'The engine lists no Mac.',
                rows: unlisted === undefined ? fleet(listed) : [],
                title: 'Fleet',
            },
            ...waiting(summary, stopped),
        ],
        says: [worded(verdict, 'Sentence'), worded(verdict, 'Line')]
            .filter((said) => said !== '')
            .join(' '),
    };
}
