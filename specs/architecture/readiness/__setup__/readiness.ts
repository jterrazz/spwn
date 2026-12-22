import type { Files } from '../../../__setup__/files.ts';
import { notOpenSentence } from '../../../__setup__/told.ts';
import { tells } from '../../../port/__setup__/stories.ts';
import type { Measured } from '../../__setup__/ceilings.ts';
import {
    droppedCases,
    droppedLines,
    droppedStories,
    storiesDropped,
} from '../../__setup__/debts.ts';
import { lines } from '../../__setup__/port.ts';

const passing = 'specs/port/stories-passing.txt';
const story = /^(?:app\/cli|extensions\/[^/]+)\/specs\/stories\/.*\.spec\.yaml$/u;

// value: the debts a decision closed, each line citing its own: reviewed, so counted beside what is owed, never in it.
const reviewed = new Set([droppedCases, droppedLines, droppedStories]);

// value: what a readiness check reads: the counts of the tree; its files; the proofs `make test` leaves to another
// target, and those of them a report says passed; and the files `make generate` changed.
export type Evidence = {
    readonly counts: readonly Measured[];
    readonly drifted: readonly string[];
    readonly elsewhere: readonly string[];
    readonly files: Files;
    readonly ran: ReadonlySet<string>;
    readonly tracked: readonly string[];
};

export type Readiness = { readonly dropped: readonly string[]; readonly gaps: readonly string[] };

function owed(count: Measured): readonly string[] {
    const closed = count.beyond ?? [];
    const written = count.count - closed.length;
    return [
        ...(written > 0 ? [`owed: ${count.name} holds ${String(written)}`] : []),
        ...closed.map((line) => `closed only: ${line}, told by no run with Spwn open`),
    ];
}

// value: the story files that count nowhere: neither passing nor dropped by a decision. One whose every run says Spwn is
// not open is no gap of its own: what it alone types is a line of its list's closed cases.
function unselected(files: Files, tracked: readonly string[]): readonly string[] {
    const counted = new Set([...lines(files.read(passing) ?? ''), ...storiesDropped(files)]);
    const sentence = notOpenSentence(files.read('app/cli/messages.yaml') ?? '');
    return tracked
        .filter((file) => story.test(file) && !counted.has(file))
        .filter((file) => tells(file, files.read(file) ?? '', sentence));
}

// invariant: ready is nothing left: every ledger empty, every story counted, every proof run where it runs, and the
// generated files as their scripts write them. The ceilings say a debt does not grow; this says whether one remains.
export function readiness(given: Evidence): Readiness {
    const ceilings = given.counts.filter((one) => one.direction === 'ceiling' && one.count > 0);
    return {
        dropped: ceilings
            .filter((one) => reviewed.has(one.name))
            .map((one) => `dropped by a decision: ${one.name} holds ${String(one.count)}`),
        gaps: [
            ...ceilings.filter((one) => !reviewed.has(one.name)).flatMap(owed),
            ...unselected(given.files, given.tracked).map((file) => `unselected: ${file}`),
            ...given.elsewhere
                .filter((file) => !given.ran.has(file))
                .map((file) => `not run: ${file}`),
            ...given.drifted.map((file) => `drifted: ${file} is not what make generate writes`),
        ],
    };
}
