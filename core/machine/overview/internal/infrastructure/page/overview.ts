import { thisMac } from '../../../../../extension/machine.ts';
import type { Block, Cell, Document, Tile } from '../../../../../extension/page.ts';
import {
    ask,
    asks,
    asksName,
    asksNothing,
    bad,
    badge,
    brief,
    briefs,
    count,
    document,
    machinePlace,
    measured,
    named,
    notice,
    ok,
    quantity,
    table,
    text,
    tile,
    tiles,
    warn,
} from '../../../../../extension/page.ts';
import { everywhere } from '../../../../../extension/scoped.ts';
import { strict } from '../../../../../extension/strict.ts';
import { machineMarked, macMarked } from '../../../../../kernel/page/navigation.ts';
import type { Marked } from '../../../../../kernel/page/navigation.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { kept } from '../../../../../kernel/secret/screen.ts';
import { overviewDocument } from '../../../contract/overview.ts';
import type { Need, Overview } from '../../../contract/overview.ts';
import { passing } from '../../../contract/rows.ts';

// value: the one act of the page: the call `needs fix` runs, by the id of a need.
export const fix = 'needs.fix';

// value: the two acts of the head of every machine, as the approved demo draws them: a machine made, and a Mac
// paired, each by the name typed in its sheet; the engine asks of each what its command line asks (plan amendment 125).
export const create = 'machines.create';
export const pair = 'devices.pair';

const byName = asks({ input: 'name', kind: asksName });

const heads = [
    ask({ asks: byName, call: create, label: 'New machine', weight: 'primary' }),
    ask({ asks: byName, call: pair, label: 'Add a Mac', weight: 'plain' }),
];

// value: the words of the scope that holds every machine, as the page says it.
const everyLabel = 'All machines';

// value: what the column Kind says of a machine of the fleet, every machine but This Mac being a virtual machine a Mac
// runs.
const guestKind = 'Virtual machine';

// value: what a cell says of a size what runs the machine holds none of, or that could not be read.
const unsized = '—';

// value: the processors a machine holds, as the column CPU says them, a dash when it holds none.
function coresOf(cpus: number | undefined): Cell {
    return cpus === undefined
        ? text({ quiet: true, text: unsized })
        : text({ text: cpus === 1 ? '1 core' : `${String(cpus)} cores` });
}

// value: the memory a machine holds in megabytes, as the column Memory says it in gigabytes to a tenth, a dash when it
// holds none.
function gigabytesOf(memory: number | undefined): Cell {
    if (memory === undefined) {
        return text({ quiet: true, text: unsized });
    }
    const gigabytes = Number((memory / 1024).toFixed(1));
    return text({ text: `${String(gigabytes)} GB` });
}

const someText = wire.sometimes(wire.text());

const missed = wire.document('OverviewMissed', { code: someText, why: wire.text() });

const rowDocument = wire.document('OverviewRow', {
    target: wire.text(),
    answer: wire.sometimes(overviewDocument),
    missed: wire.sometimes(missed),
});

const scopedDocument = wire.document('OverviewScoped', {
    scope: wire.text(),
    span: wire.sometimes(wire.text()),
    rows: wire.list(rowDocument),
});

function counted(needs: number): string {
    if (needs === 0) {
        return 'nothing needs you';
    }
    return needs === 1 ? '1 thing needs you' : `${String(needs)} things need you`;
}

// value: the head of the page of every machine: the needs of the machines read, and how many could not be read, so a
// scope with a machine unread never says that nothing needs the owner.
function countedOf(needs: number, unread: number): string {
    if (unread === 0) {
        return counted(needs);
    }
    const unseen = unread === 1 ? '1 machine not read' : `${String(unread)} machines not read`;
    return needs === 0 ? unseen : `${counted(needs)} · ${unseen}`;
}

// value: each need a notice in its tone, its title the need's words after `before`.
function noticed(needs: readonly Need[], before: string): readonly Block[] {
    return needs.map((need) =>
        notice({
            ...(need.fixes
                ? {
                      action: ask({
                          asks: asks({ kind: asksNothing }),
                          call: fix,
                          label: 'Fix',
                          target: need.id,
                          weight: 'plain',
                      }),
                  }
                : {}),
            detail: kept(need.repair),
            title: before + kept(need.says),
            tone: need.tone === 'bad' ? bad : warn,
        }),
    );
}

function summary(read: Overview): string {
    if (read.needs.length > 0) {
        return counted(read.needs.length);
    }
    if (read.stopped === true) {
        return 'not read while stopped';
    }
    return passing(read.verdict) ? counted(0) : (read.verdict?.says ?? 'No observations');
}

// invariant: the presenter is pure: it folds what `overview.read` answered into the document of the Overview page,
// in the shape the desktop draws it, and says nothing the answer did not give. Each need is a notice in its tone, its
// words as the needs brick read them, screened since a tool may have written them, in their rank; a need `needs fix` runs a call for carries the one button that
// asks it, by its id, and any other carries none, so nothing drawn here runs what was not read on this Mac. Then the
// line each page says of the machine; the head counts what needs the owner.
export function overview(answer: string): Document {
    const read = strict(answer, overviewDocument);
    return document({
        blocks: [
            ...noticed(read.needs, ''),
            briefs({
                briefs: read.lines.map((line) =>
                    brief({ says: kept(line.says), title: line.title }),
                ),
                none: `No page says anything of ${read.machine} yet.`,
            }),
        ],
        says: `${read.machine} · ${summary(read)}`,
    });
}

type Counts = {
    readonly listed: number;
    readonly needs: number;
    readonly running: number;
    readonly unread: number;
};

// value: the two tiles of the page of every machine: how many of the machines listed run, and how many things wait on
// the owner.
function counting(counts: Counts): readonly Tile[] {
    const ran = quantity({
        of: counts.listed,
        things: 'machines',
        unit: count,
        value: counts.running,
    });
    const waiting = quantity({ unit: count, value: counts.needs });
    return [
        tile({
            line: counts.unread === 0 ? 'read now' : `${String(counts.unread)} not read`,
            reads: measured({ amount: ran }),
            title: 'Running',
        }),
        tile({
            line:
                counts.needs > 0
                    ? 'see the notices above'
                    : counts.unread > 0 || counts.listed === 0
                      ? 'checks incomplete'
                      : 'nothing',
            reads: measured({ amount: waiting }),
            title: 'Needs you',
        }),
    ];
}

// value: the mark of the machine at `at` of the scope, as the tree marks it: This Mac by its icon, flat, and each machine
// it runs by the dot of the next colour, nested, counted among the machines before it that are not This Mac (D23).
function markOf(targets: readonly string[], at: number): Marked {
    if (targets[at] === thisMac) {
        return macMarked;
    }
    return machineMarked(targets.slice(0, at).filter((one) => one !== thisMac).length);
}

function stateOf(answer: Overview): readonly Cell[] {
    const { needs } = answer;
    if (answer.stopped === true && needs.length === 0) {
        return [
            text({ quiet: true, text: 'not read while stopped' }),
            badge({ text: 'Stopped', tone: ok }),
        ];
    }
    if (needs.length === 0 && !passing(answer.verdict)) {
        return [
            text({ quiet: true, text: kept(summary(answer)) }),
            badge({
                text: (answer.verdict?.differ ?? 0) > 0 ? 'Needs you' : 'Not read',
                tone: warn,
            }),
        ];
    }
    return [
        text({ text: counted(needs.length) }),
        needs.length > 0
            ? badge({ text: 'Needs you', tone: warn })
            : badge({ text: 'Fine', tone: ok }),
    ];
}

function incomplete(answer: Overview | undefined): boolean {
    return (
        answer === undefined ||
        (answer.needs.length === 0 && (answer.stopped === true || !passing(answer.verdict)))
    );
}

// invariant: the fleet requires positive evidence for each machine, including a quiet one.
export function every(scoped: string): Document {
    const read = strict(scoped, scopedDocument);
    const notices: Block[] = [];
    const targets = read.rows.map((row) => row.target);
    const rows = read.rows.map((row, at) => {
        const marked = markOf(targets, at);
        const label = row.answer?.title ?? row.target;
        const machine = named({ label, ...marked, opens: machinePlace(row.target) });
        const kind = text({ quiet: true, text: marked.nested ? guestKind : thisMac });
        const sized = [coresOf(row.answer?.cpus), gigabytesOf(row.answer?.memory)];
        if (row.answer === undefined) {
            return [
                machine,
                kind,
                ...sized,
                text({ quiet: true, text: kept(row.missed?.why ?? 'not read') }),
                badge({ text: 'Not read', tone: warn }),
            ];
        }
        const { needs } = row.answer;
        notices.push(...noticed(needs, `${row.target} · `));
        return [machine, kind, ...sized, ...stateOf(row.answer)];
    });
    const needs = read.rows.reduce((sum, row) => sum + (row.answer?.needs.length ?? 0), 0);
    const unread = read.rows.filter(({ answer }) => incomplete(answer)).length;
    const running = read.rows.filter(
        (row) => row.answer !== undefined && row.answer.stopped !== true,
    ).length;
    return document({
        actions: heads,
        blocks: [
            ...notices,
            tiles({ tiles: counting({ listed: read.rows.length, needs, running, unread }) }),
            table({
                columns: ['Machine', 'Kind', 'CPU', 'Memory', 'Needs', 'State'],
                none: 'No machine is listed.',
                rows,
                title: 'Fleet',
            }),
        ],
        says: `${read.scope === everywhere ? everyLabel : read.scope} · ${read.rows.length === 0 ? 'No machines' : countedOf(needs, unread)}`,
    });
}
