import type { Files } from './files.ts';

// value: one run of a story as a pending list reads it: the words after the program's name, joined by one space, the
// status it must exit with when it says one, and what it must print, each of its two streams followed by a newline.
export type Run = { readonly command: string; readonly exit?: number; readonly output: string };

// value: the commands of the command line as the reference page declares them: each one's words, the pending list it
// answers on, and the options it takes.
export type Command = {
    readonly list: string;
    readonly options: readonly string[];
    readonly words: string;
};

// value: the pending list of the command line's own stories, which answers for every command no extension owns.
export const ownList = 'apps/cli/specs/stories/pending.txt';

const storySuffix = '.spec.yaml';
const fixtures = '__fixtures__';

function field(of: unknown, name: string): unknown {
    return typeof of === 'object' && of !== null ? Reflect.get(of, name) : undefined;
}

function printed(of: unknown): string {
    return typeof of === 'string' ? `${of}\n` : '';
}

function runOf(step: unknown): Run {
    const command = field(step, 'command');
    const exit = field(step, 'exit');
    return {
        command: typeof command === 'string' ? command.split(/\s+/u).filter(Boolean).join(' ') : '',
        ...(typeof exit === 'number' ? { exit } : {}),
        output: printed(field(step, 'stdout')) + printed(field(step, 'stderr')),
    };
}

function storyFiles(files: Files, folder: string): readonly string[] {
    return files
        .list(folder)
        .filter((entry) => entry.name !== fixtures)
        .flatMap((entry) => {
            const path = `${folder}/${entry.name}`;
            if (entry.folder) {
                return storyFiles(files, path);
            }
            return entry.name.endsWith(storySuffix) ? [path] : [];
        });
}

// invariant: the runs of a list are those of the stories under its own folder, never a fixture's, and never a story
// file parked for a later space (`specs/stories/parked.txt`), whose commands no program has yet; a file that is no
// story document runs nothing.
export function runsOf(
    files: Files,
    folder: string,
    parked: ReadonlySet<string> = new Set(),
): readonly Run[] {
    return storyFiles(files, folder)
        .filter((path) => !parked.has(path))
        .flatMap((path) => {
            const story: unknown = Bun.YAML.parse(files.read(path) ?? '');
            const steps = field(story, 'runs');
            return Array.isArray(steps) ? steps.map(runOf) : [];
        });
}

function escaped(text: string): string {
    return text.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
}

// value: the sentence of the message `not-open` in the command line's messages, its slot `{program}` standing for any
// name a program answers to, and `{app}` for the product's word and what follows it in an app's name, as a program
// says it or as a story holds it, `Spwn` then any text.
export function notOpenSentence(messages: string): RegExp {
    const parsed: unknown = Bun.YAML.parse(messages);
    const listed = field(parsed, 'messages');
    const items: readonly unknown[] = Array.isArray(listed) ? listed : [];
    const said = items.find((one) => field(one, 'id') === 'not-open');
    const says = field(said, 'says');
    if (typeof says !== 'string' || says === '') {
        throw new Error('the messages of the command line hold no sentence for `not-open`');
    }
    // invariant: the sentence ends its line, so an answer that opens with the same words, a finding of the doctor
    // that says Spwn is not open and why, is no not-open run.
    return new RegExp(
        `${escaped(says)
            .replace(String.raw`\{program\}`, '[a-z][a-z0-9-]*')
            .replace(String.raw`\{app\}`, String.raw`Spwn[^.\n]*?`)}(?=\\n|$)`,
        'u',
    );
}

// invariant: a run that prints "Spwn is not open" tells nothing but `not-open`, whatever it typed or exits with.
export function answersNotOpen(run: Run, sentence: RegExp): boolean {
    return sentence.test(run.output);
}

function cells(row: string): readonly string[] {
    return row
        .trim()
        .replace(/^\|/u, '')
        .replace(/\|$/u, '')
        .split('|')
        .map((cell) => cell.trim());
}

function quoted(cell: string): readonly string[] {
    return [...cell.matchAll(/`(?<quoted>[^`]*)`/gu)].map((found) => found.groups?.quoted ?? '');
}

function optionsIn(cell: string): readonly string[] {
    return [...cell.matchAll(/(?:^|[\s[`])(?<option>--[a-z][a-z0-9-]*)/gu)].map(
        (found) => found.groups?.option ?? '',
    );
}

type Columns = {
    readonly call: number;
    readonly command: number;
    readonly options: number;
    readonly takes: number;
};

function columnsOf(header: readonly string[]): Columns | undefined {
    const columns = {
        call: header.indexOf('Call'),
        command: header.indexOf('Command'),
        options: header.indexOf('Options'),
        takes: header.indexOf('Takes'),
    };
    return Object.values(columns).every((index) => index >= 0) ? columns : undefined;
}

function commandOf(
    row: readonly string[],
    columns: Columns,
    extensions: ReadonlyMap<string, string>,
): Command | undefined {
    const [form = ''] = quoted(row[columns.command] ?? '');
    const [call = ''] = quoted(row[columns.call] ?? '');
    const words = form.replace(/^spwn /u, '');
    if (!form.startsWith('spwn ') || words === '') {
        return undefined;
    }
    const folder = extensions.get(call.split('.')[0] ?? '');
    return {
        list: folder === undefined ? ownList : `${folder}/specs/stories/pending.txt`,
        options: [
            ...new Set([
                ...optionsIn(row[columns.takes] ?? ''),
                ...optionsIn(row[columns.options] ?? ''),
            ]),
        ],
        words,
    };
}

// invariant: the commands are read from every table of the reference page whose header has a command, its call, what
// it takes and its options; a command whose call is named for an extension answers on that extension's list.
export function commandsOf(
    page: string,
    extensions: ReadonlyMap<string, string>,
): readonly Command[] {
    let columns: Columns | undefined;
    const found: Command[] = [];
    for (const line of page.split('\n')) {
        if (!line.startsWith('|')) {
            columns = undefined;
        } else if (columns === undefined) {
            columns = columnsOf(cells(line));
        } else {
            const one = commandOf(cells(line), columns, extensions);
            if (one !== undefined) {
                found.push(one);
            }
        }
    }
    return found;
}

function runs(run: Run, words: string): boolean {
    return run.command === words || run.command.startsWith(`${words} `);
}

function takes(run: Run, option: string): boolean {
    return run.command.split(' ').some((word) => word === option || word.startsWith(`${option}=`));
}

function linesOf(run: Run, command: Command): readonly string[] {
    return [
        `command ${command.words}`,
        ...command.options
            .filter((option) => takes(run, option))
            .map((option) => `option ${command.words} ${option}`),
    ];
}

function tells(run: Run, line: string, commands: readonly Command[]): boolean {
    return commands.some(
        (command) => runs(run, command.words) && linesOf(run, command).includes(line),
    );
}

// invariant: a line a not-open run alone stands for is owed still: each command a not-open run of the list's stories
// types, and each of its options the run takes, that no other run of those stories tells (a run that prints something
// and answers anything but not-open) and the list does not hold.
export function standsFor(
    list: string,
    given: {
        readonly commands: readonly Command[];
        readonly pending: readonly string[];
        readonly runs: readonly Run[];
        readonly sentence: RegExp;
    },
): readonly string[] {
    const own = given.commands.filter((command) => command.list === list);
    const closed = given.runs.filter((run) => answersNotOpen(run, given.sentence));
    const telling = given.runs.filter(
        (run) => !answersNotOpen(run, given.sentence) && run.output.trim() !== '',
    );
    const stood = new Set(
        closed.flatMap((run) =>
            own
                .filter((command) => runs(run, command.words))
                .flatMap((command) => linesOf(run, command)),
        ),
    );
    const waiting = new Set(given.pending);
    return [...stood]
        .filter((line) => !waiting.has(line) && !telling.some((run) => tells(run, line, own)))
        .toSorted();
}
