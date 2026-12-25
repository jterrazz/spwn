export type Part = { readonly index: number; readonly of: number };

// value: the part a run is asked for, `--part=2/4` the second of four; a run given none is the whole.
export function partIn(words: readonly string[]): Part | undefined {
    const word = words.find((one) => one.startsWith('--part='))?.slice('--part='.length);
    if (word === undefined) {
        return undefined;
    }
    const [, index = '0', of = '0'] = /^(?<index>[1-9]\d?)\/(?<of>[1-9]\d?)$/u.exec(word) ?? [];
    if (index === '0' || Number(index) > Number(of)) {
        throw new Error(`refused: ${word} names no part: 2/4 is the second of four`);
    }
    return { index: Number(index), of: Number(of) };
}

// value: what each file costs, read from a table of `<seconds> <path>` lines: a file it does not name costs what its
// ending does, on the line `<seconds> *<ending>`, so a new file is dealt as any other and a line gone stale weighs on none.
export function costsIn(table: string): (file: string) => number {
    const lines = table
        .split('\n')
        .map((line) => line.trim().split(' '))
        .map(([seconds = '', name = '']) => [name, Number(seconds)] as const);
    const named = new Map(lines);
    const endings = lines.filter(([name]) => name.startsWith('*'));
    return (file) =>
        named.get(file) ?? endings.find(([name]) => file.endsWith(name.slice(1)))?.[1] ?? 1;
}

// invariant: every file given is in exactly one part, and the same files are dealt the same way on every runner: the
// dearest first, each to the part that costs the least so far.
export function dealt(
    files: readonly string[],
    cost: (file: string) => number,
    of: number,
): readonly (readonly string[])[] {
    const parts = Array.from({ length: of }, () => ({ files: new Array<string>(), seconds: 0 }));
    const dearest = files
        .toSorted()
        .map((file) => ({ file, seconds: cost(file) }))
        .toSorted((left, right) => right.seconds - left.seconds);
    for (const { file, seconds } of dearest) {
        const [least] = parts.toSorted((left, right) => left.seconds - right.seconds);
        if (least !== undefined) {
            least.files.push(file);
            least.seconds += seconds;
        }
    }
    return parts.map((part) => part.files.toSorted());
}

// invariant: a part that holds no file is refused, since it would pass having run nothing.
export function heldBy(
    part: Part,
    files: readonly string[],
    cost: (file: string) => number,
): readonly string[] {
    const held = dealt(files, cost, part.of)[part.index - 1] ?? [];
    if (held.length === 0) {
        throw new Error(
            `refused: part ${String(part.index)} of ${String(part.of)} holds no test, among ${String(files.length)} file(s)`,
        );
    }
    return held;
}

// value: what one report says of a file: how many tests it declares, and the seconds they took.
export type Told = { readonly file: string; readonly seconds: number; readonly tests: number };

const read = (value: unknown, key: string): unknown =>
    typeof value === 'object' && value !== null ? Reflect.get(value, key) : undefined;

function listed(value: unknown, key: string): readonly unknown[] {
    const list = read(value, key);
    return Array.isArray(list) ? list : [];
}

// value: the files of a report, of `bun test` in XML or of vitest in JSON, by their path from the root. `bun test` tells
// one file twice when a test of it moves to another folder: by its path from the root, then by its whole path.
export function toldBy(report: string, root: string): readonly Told[] {
    const inside = (path: string): string =>
        path.startsWith(`${root}/`) ? path.slice(root.length + 1) : path;
    if (report.trimStart().startsWith('<')) {
        const told = new Map<string, Told>();
        for (const { groups } of report.matchAll(
            /^ {2}<testsuite name="[^"]*" file="(?<file>[^"]+)" tests="(?<tests>\d+)"[^>]* time="(?<time>[\d.]+)"/gmu,
        )) {
            const file = inside(groups?.file ?? '');
            const before = told.get(file);
            told.set(file, {
                file,
                seconds: Number(groups?.time) + (before?.seconds ?? 0),
                tests: Number(groups?.tests) + (before?.tests ?? 0),
            });
        }
        return [...told.values()];
    }
    return listed(JSON.parse(report), 'testResults').map((one) => ({
        file: inside(String(read(one, 'name'))),
        seconds: (Number(read(one, 'endTime')) - Number(read(one, 'startTime'))) / 1000,
        tests: listed(one, 'assertionResults').length,
    }));
}

// value: whether every test of a file awaits the real kernel of a marked throwaway guest, `realKernels()`: anywhere else
// it declares none, and says nothing in a report.
export function awaitsGuest(source: string): boolean {
    const tests = [...source.matchAll(/\btest(?:\.\w+)*\((?<given>\w*)/gu)];
    return tests.length > 0 && tests.every(({ groups }) => groups?.given === 'realKernels');
}

// invariant: the parts are the whole when every file on the disk ran a test in one part and in one alone: a file no
// part was given, a part whose report is missing, and a file two parts ran are each named.
export function amiss(files: readonly string[], told: readonly Told[]): readonly string[] {
    const times = new Map<string, number>();
    for (const { file } of told.filter(({ tests }) => tests > 0)) {
        times.set(file, (times.get(file) ?? 0) + 1);
    }
    return [
        ...files.filter((file) => !times.has(file)).map((file) => `ran no test: ${file}`),
        ...[...times]
            .filter(([, count]) => count > 1)
            .map(([file, count]) => `ran in ${String(count)} parts: ${file}`),
        ...[...times.keys()]
            .filter((file) => !files.includes(file))
            .map((file) => `ran, and is no file of the list: ${file}`),
    ];
}

export const secondsOf = (told: readonly Told[]): number =>
    told.reduce((sum, { seconds }) => sum + seconds, 0);

const mean = (told: readonly Told[]): number => secondsOf(told) / Math.max(1, told.length);

// value: the table a run leaves for the next deals: the files that cost the most by their name, and the mean of the
// others of each ending; then the lines it was given to keep.
export function costed(told: readonly Told[], kept: readonly string[]): string {
    const endings = [...new Set(told.map(({ file }) => file.slice(file.lastIndexOf('.'))))];
    const lines = endings.flatMap((ending) => {
        const files = told
            .filter(({ file }) => file.endsWith(ending))
            .toSorted((left, right) => right.seconds - left.seconds);
        const dear = files.filter(({ seconds }) => seconds > 1.5 * mean(files) + 1);
        const rest = files.slice(dear.length);
        return [
            `${mean(rest).toFixed(2)} *${ending}`,
            ...dear.map(({ file, seconds }) => `${seconds.toFixed(1)} ${file}`),
        ];
    });
    return `${[...lines, ...kept].join('\n')}\n`;
}
