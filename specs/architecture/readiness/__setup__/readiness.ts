import type { Files } from '../../../__setup__/files.ts';
import { tells } from '../../../__setup__/stories.ts';
import { notOpenSentence } from '../../../__setup__/told.ts';
import type { Measured } from '../../__setup__/ceilings.ts';
import {
    droppedCases,
    droppedLines,
    droppedStories,
    storiesDropped,
} from '../../__setup__/debts.ts';
import { lines } from '../../__setup__/port.ts';

const passing = 'specs/port/stories-passing.txt';
// value: the fields a plugin may declare that nothing reads yet, each with why.
const unread = 'core/plugin/specs/schema/no-consumer.yaml';
const story = /^(?:app\/cli|extensions\/[^/]+)\/specs\/stories\/.*\.spec\.yaml$/u;

// value: the debts a decision closed, each line citing its own: reviewed, so counted beside what is owed, never in it.
const reviewed = new Set([droppedCases, droppedLines, droppedStories]);

// value: how one test ended in one report.
export type Case = {
    readonly ended: 'failed' | 'passed' | 'skipped';
    readonly file: string;
    readonly name: string;
};

// value: what a readiness check reads: the cases of the reports it is handed; the counts of the tree; its files; the
// proofs `make test` leaves to another target; and the files `make generate` changed.
export type Evidence = {
    readonly cases: readonly Case[];
    readonly counts: readonly Measured[];
    readonly drifted: readonly string[];
    readonly elsewhere: readonly string[];
    readonly files: Files;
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
export function unselected(files: Files, tracked: readonly string[]): readonly string[] {
    const counted = new Set([...lines(files.read(passing) ?? ''), ...storiesDropped(files)]);
    const sentence = notOpenSentence(files.read('app/cli/messages.yaml') ?? '');
    return tracked
        .filter((file) => story.test(file) && !counted.has(file))
        .filter((file) => tells(file, files.read(file) ?? '', sentence));
}

// value: the folders that hold stories: the command line's, and each extension's own.
function storyFolders(files: Files): readonly string[] {
    const extensions = files.list('extensions').filter((entry) => entry.folder);
    return [
        'app/cli/specs/stories',
        ...extensions.map((entry) => `extensions/${entry.name}/specs/stories`),
    ];
}

// value: every story file below a folder as the tree holds it, a folder of fixtures left aside: what a story reads there
// is its ground, never a story.
function storiesBelow(files: Files, folder: string): readonly string[] {
    return files.list(folder).flatMap((entry) => {
        const path = `${folder}/${entry.name}`;
        if (entry.folder) {
            return entry.name === '__fixtures__' ? [] : storiesBelow(files, path);
        }
        return entry.name.endsWith('.spec.yaml') ? [path] : [];
    });
}

// invariant: `make test` and CI run the stories `specs/port/stories-passing.txt` lists and no other, so a story in
// neither list is run by nothing, red or green. Each is named with what settles it, read from the tree as it is written:
// a story nobody added to git yet is found too.
export function unlisted(files: Files): readonly string[] {
    const written = storyFolders(files).flatMap((folder) => storiesBelow(files, folder));
    return unselected(files, written).map(
        (file) =>
            `${file} is in neither ${passing} nor ${droppedStories}, so no run tells it: run it alone on Linux as docs/guides/test.md says, repair what is red, add its path to ${passing} and raise the floor of that list in specs/architecture/ceilings.txt`,
    );
}

// value: the cases of a JUnit report, as `bun test` and `make real` write one.
export function casesIn(report: string): readonly Case[] {
    const written =
        /<testcase name="(?<name>[^"]*)" classname="(?<of>[^"]*)"[^>]*? file="(?<file>[^"]*)"[^>]*?(?:\/>|>(?<said>.*?)<\/testcase>)/gsu;
    return [...report.matchAll(written)].map((one) => {
        const { file = '', name = '', of = '', said = '' } = one.groups ?? {};
        const failed = /<(?:failure|error)\b/u.test(said);
        const passed = !said.includes('<skipped');
        return {
            ended: failed ? 'failed' : passed ? 'passed' : 'skipped',
            file,
            name: `${of} ${name}`,
        };
    });
}

// invariant: a proof counts for the cases that passed alone: a failed one is a gap, one skipped is a gap until another
// report passes it, and a proof of another host is run once a case of it passed. With no report of `make test` nobody
// knows what it skips, which is a gap of its own.
function unproved(cases: readonly Case[], elsewhere: readonly string[]): readonly string[] {
    const keyed = (one: Case): string => `${one.file}\t${one.name}`;
    const passed = cases.filter((one) => one.ended === 'passed');
    const done = new Set(passed.map(keyed));
    const run = new Set(passed.map((one) => one.file));
    const away = new Set(elsewhere);
    const counted = (ended: Case['ended'], keep: (one: Case) => boolean): readonly string[] => {
        const files = Map.groupBy(
            cases.filter((one) => one.ended === ended && keep(one)),
            (one) => one.file,
        );
        return [...files].map(
            ([file, held]) => `${ended}: ${file} holds ${String(new Set(held.map(keyed)).size)}`,
        );
    };
    return [
        ...elsewhere.filter((file) => !run.has(file)).map((file) => `not run: ${file}`),
        ...counted('failed', () => true),
        ...counted('skipped', (one) => !done.has(keyed(one))),
        ...(cases.some((one) => !away.has(one.file))
            ? []
            : [
                  'not given: the report of make test, .artifacts/reach/tests.xml, which names what it skips',
              ]),
    ];
}

function unreadFields(files: Files): readonly string[] {
    const held = lines(files.read(unread) ?? '').length;
    return held > 0 ? [`no effect: ${unread} holds ${String(held)}`] : [];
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
            ...unreadFields(given.files),
            ...unproved(given.cases, given.elsewhere),
            ...given.drifted.map((file) => `drifted: ${file} is not what make generate writes`),
        ],
    };
}
