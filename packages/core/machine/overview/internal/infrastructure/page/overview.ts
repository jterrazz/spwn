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
    plain,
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
import type { Need } from '../../../contract/overview.ts';
import { standingOf } from '../../domain/standing.ts';
import type { Standing, Stood } from '../../domain/standing.ts';

// value: the one act of the page: the call `needs fix` runs, by the id of a need.
export const fix = 'needs.fix';

// value: the two acts of the head of every machine, as the approved demo draws them: a machine made, and a Mac
// paired, each by the name typed in its sheet; the engine asks of each what its command line asks.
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

// value: what a machine says of itself: its own words when it has some, else the count of what needs the owner.
function summary(stood: Stood): string {
    return stood.says === undefined ? counted(stood.things) : kept(stood.says);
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
                none:
                    read.stopped === true
                        ? `${read.machine} is stopped, so nothing is read of it.`
                        : `No page says anything of ${read.machine} yet.`,
            }),
        ],
        says: `${read.machine} · ${summary(standingOf(read))}`,
    });
}

type Counts = {
    readonly listed: number;
    readonly notices: number;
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
                counts.notices > 0
                    ? 'see the notices above'
                    : counts.needs > 0
                      ? 'see the machines below'
                      : counts.unread > 0
                        ? 'checks incomplete'
                        : 'nothing',
            reads: measured({ amount: waiting }),
            title: 'Needs you',
        }),
    ];
}

// value: the mark of the machine at `at` of the scope, as the tree marks it: This Mac by its icon, flat, and each machine
// it runs by the dot of the next colour, nested, counted among the machines before it that are not This Mac.
function markOf(targets: readonly string[], at: number): Marked {
    if (targets[at] === thisMac) {
        return macMarked;
    }
    return machineMarked(targets.slice(0, at).filter((one) => one !== thisMac).length);
}

// value: the badge of each standing. What is expected of no one is said in a plain word, never as a warning.
const badges: Readonly<Record<Standing, Cell>> = {
    fine: badge({ text: 'Fine', tone: ok }),
    needs: badge({ text: 'Needs you', tone: warn }),
    quiet: badge({ text: 'No checks', tone: plain }),
    stopped: badge({ text: 'Stopped', tone: ok }),
    unread: badge({ text: 'Not read', tone: warn }),
};

function stateOf(stood: Stood): readonly Cell[] {
    const quiet = stood.says !== undefined;
    return [text({ quiet, text: summary(stood) }), badges[stood.standing]];
}

// invariant: the fleet requires positive evidence for Fine, and counts each machine as it stands (`standingOf`).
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
                badges.unread,
            ];
        }
        const { needs } = row.answer;
        notices.push(...noticed(needs, `${row.target} · `));
        return [machine, kind, ...sized, ...stateOf(standingOf(row.answer))];
    });
    const stood = read.rows.map(({ answer }) => standingOf(answer));
    const needs = stood.reduce((sum, one) => sum + one.things, 0);
    const unread = stood.filter((one) => one.standing === 'unread').length;
    const running = read.rows.filter(
        (row) => row.answer !== undefined && row.answer.stopped !== true,
    ).length;
    return document({
        actions: heads,
        blocks: [
            ...notices,
            tiles({
                tiles: counting({
                    listed: read.rows.length,
                    needs,
                    notices: notices.length,
                    running,
                    unread,
                }),
            }),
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
