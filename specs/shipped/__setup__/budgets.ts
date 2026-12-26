// value: the file the budgets are written in, one `<measure> <system> <limit> <unit>` a line, or
// `<measure> <system> OWED <why>` for a budget no bench can measure yet; a line opened by `#` says where a number came
// from and counts nothing.
export const budgetsFile = 'specs/shipped/weight/budgets.txt';

// value: the systems a budget holds on: the Linux of a marked bench, and the macOS of the build VM.
export type System = 'linux' | 'macos';
export const systems: readonly System[] = ['linux', 'macos'];

// value: what a budget is counted in: megabytes of 1,000,000 bytes or milliseconds for a weight, and what an hour
// takes for the energy (`specs/shipped/energy`).
export type Unit = 'bytes' | 'MB' | 'ms' | 'programs' | 's' | 'waits' | 'wakeups';

// value: the measures a gate takes, by name; `none` marks one that may read 0, and whose budget may then be 0.
export type Measures = ReadonlyMap<
    string,
    { readonly none?: true; readonly on: readonly System[]; readonly unit: Unit }
>;

// value: each measure the gate takes, by its name, with its unit and the systems it is taken on: the engine's memory as
// it ships, 5 s after it first answers, 300 s idle after, what it kept of 100 calls a second for 30 s (the least read
// over the 2 s after them), and 30 s after that load, counted as resident memory (rss) on Linux and as the physical footprint (`footprint <pid>`) on macOS,
// where the resident size keeps the allocator's freed pages (1.3 GB resident against 55 to 71 MB of footprint) and the
// footprint also gives the peak the engine reached; the most it held while the app's window opened on a home that has served,
// 8 machines and a day of samples, which `opening.ts` makes; the command line's warm `--version` and `status`, the median of 50
// runs; the size of each program and of the app bundle; and the engine's memory with one machine started and beating
// for 10 minutes.
export const measures: Measures = new Map([
    ['engine-rss-start', { on: ['linux'], unit: 'MB' }],
    ['engine-rss-idle', { on: ['linux'], unit: 'MB' }],
    ['engine-rss-load', { on: ['linux'], unit: 'MB' }],
    ['engine-rss-after-load', { on: ['linux'], unit: 'MB' }],
    ['engine-rss-opening', { on: ['linux'], unit: 'MB' }],
    ['engine-rss-one-machine-beating', { on: ['linux'], unit: 'MB' }],
    ['engine-footprint-start', { on: ['macos'], unit: 'MB' }],
    ['engine-footprint-idle', { on: ['macos'], unit: 'MB' }],
    ['engine-footprint-load', { on: ['macos'], unit: 'MB' }],
    ['engine-footprint-after-load', { on: ['macos'], unit: 'MB' }],
    ['engine-footprint-peak', { on: ['macos'], unit: 'MB' }],
    ['engine-footprint-opening', { on: ['macos'], unit: 'MB' }],
    ['engine-footprint-one-machine-beating', { on: ['macos'], unit: 'MB' }],
    ['cli-version', { on: systems, unit: 'ms' }],
    ['cli-status', { on: systems, unit: 'ms' }],
    ['engine-size', { on: systems, unit: 'MB' }],
    ['cli-size', { on: systems, unit: 'MB' }],
    ['bundle-size', { on: ['macos'], unit: 'MB' }],
]);

// value: one line of the budgets: a limit the measure may reach and never pass, or a budget owed, with why.
export type Budget =
    | {
          readonly kind: 'limit';
          readonly limit: number;
          readonly measure: string;
          readonly system: System;
          readonly unit: Unit;
      }
    | {
          readonly kind: 'owed';
          readonly measure: string;
          readonly system: System;
          readonly why: string;
      };

function isSystem(word: string): word is System {
    return word === 'linux' || word === 'macos';
}

// value: a limit read from the words after the system, given the line, its measure, its system and the measure's unit.
function limitOf(
    line: string,
    named: { readonly measure: string; readonly system: System; readonly unit: Unit },
    words: readonly string[],
    none: boolean,
): Budget | string {
    const [amount = '', unit = '', ...more] = words;
    if (!/^\d+(?:\.\d+)?$/u.test(amount) || (Number(amount) === 0 && !none) || more.length > 0) {
        return `\`${line}\` is no \`<measure> <system> <limit> <unit>\` with a limit above 0`;
    }
    if (unit !== named.unit) {
        return `${named.measure} is counted in ${named.unit}, not in \`${unit}\``;
    }
    return { kind: 'limit', limit: Number(amount), ...named };
}

function lineOf(line: string, taken: Measures): Budget | string {
    const [measure = '', system = '', ...words] = line.split(' ');
    const known = taken.get(measure);
    if (known === undefined) {
        return `\`${measure}\` is no measure the gate takes`;
    }
    if (!isSystem(system) || !known.on.includes(system)) {
        return `${measure} is taken on ${known.on.join(' and ')}, not on \`${system}\``;
    }
    if (words[0] !== 'OWED') {
        return limitOf(line, { measure, system, unit: known.unit }, words, known.none === true);
    }
    const why = words.slice(1).join(' ').trim();
    return why === ''
        ? `${measure} ${system} is owed and says not why`
        : { kind: 'owed', measure, system, why };
}

// invariant: the budgets are read whole or refused: each line a measure the gate takes, on a system it is taken on,
// with a limit above 0 in its own unit or owed with why, and no measure twice on one system.
export function budgetsOf(
    text: string,
    taken: Measures = measures,
): {
    readonly budgets: readonly Budget[];
    readonly refused: readonly string[];
} {
    const budgets: Budget[] = [];
    const refused: string[] = [];
    for (const [index, line] of text.split('\n').entries()) {
        if (line === '' || line.startsWith('#')) {
            continue;
        }
        const read = lineOf(line, taken);
        const at = `budgets.txt:${String(index + 1)}`;
        if (typeof read === 'string') {
            refused.push(`${at}: ${read}`);
        } else if (
            budgets.some((one) => one.measure === read.measure && one.system === read.system)
        ) {
            refused.push(`${at}: ${read.measure} ${read.system} is written twice`);
        } else {
            budgets.push(read);
        }
    }
    return { budgets, refused };
}

// invariant: every measure has its line on every system it is taken on, so a budget cannot be left out by omission.
export function unbudgeted(
    budgets: readonly Budget[],
    taken: Measures = measures,
): readonly string[] {
    return [...taken].flatMap(([measure, known]) =>
        known.on
            .filter(
                (system) =>
                    !budgets.some((one) => one.measure === measure && one.system === system),
            )
            .map((system) => `${measure} ${system} has no line in budgets.txt`),
    );
}

const said = (value: number): string => String(Math.round(value * 10) / 10);

// value: whether a reading says something: a number above 0, or 0 where its measure may read none.
function tells(value: number, none = false): boolean {
    return Number.isFinite(value) && (value > 0 || (none && value === 0));
}

// invariant: a measure is green only when it read a number above 0 that does not pass its limit: one that read
// nothing, 0 where it may not, or no number is red, as is one above its limit, and one taken with no budget; an owed budget is named and
// never green nor red, since nothing measures it.
export function judged(
    budgets: readonly Budget[],
    system: System,
    measured: ReadonlyMap<string, number | undefined>,
    taken: Measures = measures,
): { readonly red: readonly string[]; readonly said: readonly string[] } {
    const red: string[] = [];
    const lines: string[] = [];
    for (const budget of budgets.filter((one) => one.system === system)) {
        if (budget.kind === 'owed') {
            lines.push(`owed ${budget.measure} ${system}: ${budget.why}`);
            continue;
        }
        const value = measured.get(budget.measure);
        const of = `${budget.measure} ${system}`;
        if (value === undefined || !tells(value, taken.get(budget.measure)?.none)) {
            red.push(`${of} read nothing, so it holds to no budget`);
        } else if (value > budget.limit) {
            red.push(
                `${of} is ${said(value)} ${budget.unit}, above its budget of ${said(budget.limit)}`,
            );
        } else {
            lines.push(`ok ${of} ${said(value)} ${budget.unit} of ${said(budget.limit)}`);
        }
    }
    for (const name of measured.keys()) {
        if (!budgets.some((one) => one.system === system && one.measure === name)) {
            red.push(`${name} ${system} was measured and has no budget`);
        }
    }
    return { red, said: [...lines, ...red.map((one) => `RED ${one}`)] };
}

// invariant: the budgets only fall from the base branch: a limit never rises, a line never leaves, and a budget
// measured never turns owed; an owed budget may become a limit, and a limit may fall.
export function risen(base: readonly Budget[], now: readonly Budget[]): readonly string[] {
    return base.flatMap((was) => {
        const of = `${was.measure} ${was.system}`;
        const is = now.find((one) => one.measure === was.measure && one.system === was.system);
        if (is === undefined) {
            return [`the budget of ${of} left budgets.txt`];
        }
        if (was.kind === 'owed') {
            return [];
        }
        if (is.kind === 'owed') {
            return [`the budget of ${of} turned owed from ${said(was.limit)} ${was.unit}`];
        }
        return is.limit > was.limit
            ? [`the budget of ${of} rose from ${said(was.limit)} to ${said(is.limit)} ${was.unit}`]
            : [];
    });
}
