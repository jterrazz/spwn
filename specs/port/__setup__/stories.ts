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

// value: the file the floor is held in: the count of stories that pass and of those run, one `name=count` a line.
export function written(passing: number, runs: number): string {
    return `passing=${String(passing)}\nruns=${String(runs)}\n`;
}

// value: the count of stories the floor holds, or zero for a file that holds none.
export function held(text: string): number {
    const found = /^passing=(?<count>\d+)$/mu.exec(text);
    return Number(found?.groups?.count ?? 0);
}

// invariant: the floor only rises: a run that passes fewer stories than it holds is refused and writes nothing.
export function settled(floor: number, passing: number): string | undefined {
    return passing < floor
        ? `refused: ${String(passing)} stories pass, and the floor holds ${String(floor)}: a floor only rises`
        : undefined;
}
