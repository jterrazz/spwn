import { dirname } from 'node:path';

import { filesOf } from '../../__setup__/files.ts';
import { answersNotOpen, runsOf } from '../../__setup__/told.ts';

// value: one story of the command line as the runner reported it: the story file from the repository's root, its title
// (empty for a file that failed before any story ran), and the first line of why it failed (empty for a story that
// passed).
export type Story = { readonly file: string; readonly reason: string; readonly title: string };

// value: what a run of the stories reported: each story, and how many passed.
export type Report = { readonly passing: number; readonly stories: readonly Story[] };

const reasonLength = 200;

function field(of: unknown, name: string): unknown {
    return typeof of === 'object' && of !== null ? Reflect.get(of, name) : undefined;
}

function items(of: unknown): readonly unknown[] {
    return Array.isArray(of) ? of : [];
}

function words(of: unknown): string {
    return typeof of === 'string' ? of : '';
}

function first(message: string): string {
    return (message.split('\n')[0] ?? '').trim().slice(0, reasonLength);
}

function relative(path: string, root: string): string {
    return path.startsWith(`${root}/`) ? path.slice(root.length + 1) : path;
}

// invariant: the report is the JSON of vitest's reporter: each file of it holds the stories it ran, each passed or not,
// and a file that failed with none holds its message; a story passes only when the reporter says `passed`, so a story
// that was skipped or never ran is not counted as passing. A story is a `.spec.yaml` file's, so the tests of the member
// that are no story (the stand-in's, the engine adapter's) are not read. A text that is no JSON is refused, never read as no story.
export function read(json: string, root: string): Report | string {
    let parsed: unknown;
    try {
        parsed = JSON.parse(json);
    } catch {
        return `refused: the runner wrote no report of stories, it said \`${first(json)}\``;
    }
    const stories = items(field(parsed, 'testResults')).flatMap((file): readonly Story[] => {
        const name = relative(words(field(file, 'name')), root);
        const ran = items(field(file, 'assertionResults'));
        if (!name.endsWith('.spec.yaml')) {
            return [];
        }
        if (ran.length === 0) {
            return field(file, 'status') === 'passed'
                ? []
                : [{ file: name, reason: first(words(field(file, 'message'))), title: '' }];
        }
        return ran.map((one) => {
            const said = words(items(field(one, 'failureMessages'))[0]);
            return {
                file: name,
                reason:
                    field(one, 'status') === 'passed'
                        ? ''
                        : first(said === '' ? 'the story did not pass' : said),
                title: words(field(one, 'title')),
            };
        });
    });
    return { passing: stories.filter((one) => one.reason === '').length, stories };
}

// value: one line a story: `pass <file> › <title>`, or `fail <file> › <title>: <reason>`, the title left out for a file
// that ran no story.
export function lines(report: Report): readonly string[] {
    return report.stories.map((one) => {
        const where = one.title === '' ? one.file : `${one.file} › ${one.title}`;
        return one.reason === '' ? `pass ${where}` : `fail ${where}: ${one.reason}`;
    });
}

// invariant: a story counts when at least one of its runs answers something but `not-open`: a story whose every run
// prints "Spwn is not open" passes on any program that says so, and tells nothing of the port. The runs are read as the
// ratchet reads them (`runsOf`), from the story's own text.
export function tells(story: string, text: string, sentence: RegExp): boolean {
    return runsOf(filesOf({ [story]: text }), dirname(story)).some(
        (run) => !answersNotOpen(run, sentence),
    );
}

// value: the story files that pass: each story of the file passed and the file ran at least one, and the file tells
// something other than `not-open`, sorted.
export function passingFiles(report: Report, counts: (file: string) => boolean): readonly string[] {
    const files = [...new Set(report.stories.map((one) => one.file))];
    return files
        .filter((file) => {
            const own = report.stories.filter((one) => one.file === file);
            return own.every((one) => one.title !== '' && one.reason === '') && counts(file);
        })
        .toSorted();
}

// value: the story files a list of dropped stories names, each the first word of its line.
export function droppedFiles(text: string): ReadonlySet<string> {
    return new Set(
        text
            .split('\n')
            .map((line) => line.trim())
            .filter((line) => line !== '')
            .map((line) => line.split(' ')[0] ?? ''),
    );
}

// invariant: a story file the port drops by a decision (`specs/port/stories-dropped.txt`) is told `dropped <file>`,
// neither passed nor failed, and never counted among the files that pass; a dropped file the run did not report is
// named, so the list holds the story files of the tree alone.
export function apart(
    report: Report,
    dropped: ReadonlySet<string>,
): { readonly kept: Report; readonly stale: readonly string[]; readonly told: readonly string[] } {
    const files = new Set(report.stories.map((one) => one.file));
    const stories = report.stories.filter((one) => !dropped.has(one.file));
    return {
        kept: { passing: stories.filter((one) => one.reason === '').length, stories },
        stale: [...dropped]
            .filter((file) => !files.has(file))
            .map((file) => `${file} is listed dropped and the run reported no such story file`),
        told: [...dropped].filter((file) => files.has(file)).map((file) => `dropped ${file}`),
    };
}

// value: the lines of the committed list of the stories that pass, one story file each, sorted as written.
export function listed(text: string): readonly string[] {
    return text
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '');
}

// invariant: the committed list is the run: a story listed that does not pass, and a story that passes and is not
// listed, are each named; the list is never written by the run.
export function differs(list: readonly string[], run: readonly string[]): readonly string[] {
    const wrote = new Set(list);
    const ran = new Set(run);
    return [
        ...list
            .filter((file) => !ran.has(file))
            .map((file) => `${file} is listed and does not pass on the TypeScript program`),
        ...run
            .filter((file) => !wrote.has(file))
            .map((file) => `${file} passes on the TypeScript program and is not listed`),
    ];
}
