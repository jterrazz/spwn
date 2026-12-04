// value: one engine a differential asks: the line it answers, what it left in its home once ended, and its end.
export interface Side {
    readonly ask: (line: string) => Promise<string>;
    readonly end: () => Promise<void>;
    readonly left: () => readonly string[];
}

// value: what the differential found: each line asked with the oracle's answer and the port's, the files each left,
// and the differences no row of the divergences lets through, each naming its call.
export type Compared = {
    readonly differences: readonly string[];
    readonly told: readonly {
        readonly line: string;
        readonly oracle: string;
        readonly port: string;
    }[];
};

// value: the home of an engine as a recording writes it (`__legacy__/go/app/specs/recorded_test.go`), so a place the engine names
// does not move from one engine to the other.
export const ownHome = '<home of the proof>';

// value: what two engines never share, said once: the process each runs as and the moment it started, which
// `engine.status` answers, and the process `engine.restart` answers; each is written as the recording of the oracle
// writes it, with no process of its own.
export const unshared: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
    'engine.restart': { pid: 0 },
    'engine.status': { pid: 0, since: '0001-01-01T00:00:00Z' },
};

export function document(text: string): unknown {
    try {
        return JSON.parse(text);
    } catch {
        return undefined;
    }
}

export function field(of: unknown, name: string): unknown {
    return typeof of === 'object' && of !== null ? Reflect.get(of, name) : undefined;
}

// value: the call a line asks, or the empty name for a line that is no call.
export function called(line: string): string {
    const name = field(document(line), 'call');
    return typeof name === 'string' ? name : '';
}

// value: the shape each field two engines never share must have before it is set aside: a process is a positive
// integer, a moment is RFC 3339 to the second.
export const shapes: Readonly<Record<string, (value: unknown) => boolean>> = {
    pid: (value) => Number.isSafeInteger(value) && Number(value) > 0,
    since: (value) =>
        typeof value === 'string' &&
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/u.test(value) &&
        !Number.isNaN(Date.parse(value)),
};

// invariant: an answer is compared as the engine wrote it, its home written as the recording writes one and the
// fields two engines never share set as the recording sets them, each only once it has its shape; an answer that is no
// JSON, or whose field has another shape, is compared as it is.
export function normalized(line: string, told: string, home: string): string {
    const placed = home === '' ? told : told.replaceAll(home, ownHome);
    const fixed = unshared[called(line)];
    const read = document(placed.trim());
    const answer = field(read, 'answer');
    if (
        fixed === undefined ||
        typeof read !== 'object' ||
        read === null ||
        typeof answer !== 'object' ||
        answer === null ||
        Object.keys(fixed).some((name) => !(shapes[name]?.(field(answer, name)) ?? false))
    ) {
        return placed;
    }
    return `${JSON.stringify({ ...read, answer: { ...answer, ...fixed } })}\n`;
}

// value: the path from the home of an entry of `tree`.
export function pathOf(entry: string): string {
    return entry.split(' ')[0] ?? '';
}

// value: the two answers a row of the divergences writes for a line: the oracle's and the port's, each exactly as told,
// the end of its line left out.
export type Told = { readonly now: string; readonly oracle: string };

// value: what the differential lets differ: the lines a row writes with their two answers, the paths the port owes,
// and the paths both engines leave otherwise, each by the very entry of the port its row pins.
export type Allowed = {
    readonly left: ReadonlySet<string>;
    readonly lines: ReadonlyMap<string, Told>;
    readonly pinned?: ReadonlyMap<string, string>;
};

// invariant: a line told alike by both engines passes, and a row that writes it is stale; a line told otherwise passes
// only by a row whose two answers are exactly those told; a row whose line was never asked is stale.
function judged(
    told: readonly { readonly line: string; readonly oracle: string; readonly port: string }[],
    allowed: ReadonlyMap<string, Told>,
): readonly string[] {
    const asked = new Set(told.map((one) => one.line));
    const unasked = [...allowed.keys()]
        .filter((line) => !asked.has(line))
        .map((line) => `a row lets ${line} differ, a line the differential never asked`);
    return [
        ...told.flatMap((one) => {
            const row = allowed.get(one.line);
            const name = called(one.line) || one.line;
            const oracle = one.oracle.trim();
            const port = one.port.trim();
            if (one.oracle === one.port) {
                return row === undefined
                    ? []
                    : [
                          `${name}: a row lets it differ, and both engines told ${port}: the row is stale`,
                      ];
            }
            if (row?.oracle === oracle && row.now === port) {
                return [];
            }
            const written =
                row === undefined
                    ? ''
                    : `, where its row writes the oracle telling ${row.oracle} and the port ${row.now}`;
            return [`${name}: the oracle told ${oracle}, the port told ${port}${written}`];
        }),
        ...unasked,
    ];
}

function both(one: string, other: readonly string[]): boolean {
    return other.some((entry) => pathOf(entry) === pathOf(one));
}

// invariant: every line is asked of both engines in the same order, then both end and their homes are read; a line
// told otherwise is a difference unless a row of the divergences writes that very line with both answers as told,
// and the files left differ only where the port owes them, as `left` names, or where both engines leave a path the
// port's entry of which is exactly the one its row pins, as `pinned` names; any other entry of that path fails.
export async function compare(
    lines: readonly string[],
    oracle: Side,
    port: Side,
    allowed: Allowed,
): Promise<Compared> {
    const told: { line: string; oracle: string; port: string }[] = [];
    for (const line of lines) {
        told.push({ line, oracle: await oracle.ask(line), port: await port.ask(line) });
    }
    await oracle.end();
    await port.end();
    const answers = judged(told, allowed.lines);
    const theirs = oracle.left();
    const ours = port.left();
    const owed = (one: string, other: readonly string[]): boolean =>
        allowed.left.has(pathOf(one)) && !other.some((entry) => pathOf(entry) === pathOf(one));
    const pin = (one: string): string | undefined => allowed.pinned?.get(pathOf(one));
    const onlyTheirs = theirs.filter(
        (one) =>
            !ours.includes(one) &&
            !owed(one, ours) &&
            !(both(one, ours) && ours.includes(pin(one) ?? '')),
    );
    const onlyOurs = ours.filter(
        (one) =>
            !theirs.includes(one) && !owed(one, theirs) && !(both(one, theirs) && pin(one) === one),
    );
    const files = [
        ...onlyTheirs.map((one) => `the oracle left ${one}`),
        ...onlyOurs.map((one) => `the port left ${one}`),
    ];
    return { differences: [...answers, ...files], told };
}

function staleOf(
    verb: string,
    lines: ReadonlySet<string>,
    composed: ReadonlySet<string>,
    declared: ReadonlySet<string>,
): readonly string[] {
    return [...lines]
        .filter((call) => declared.has(call) || !composed.has(call))
        .map((call) =>
            declared.has(call)
                ? `untranslated.txt ${verb} ${call}, which the port declares: the line is stale`
                : `untranslated.txt ${verb} ${call}, which the oracle does not compose`,
        );
}

// invariant: the calls compared are those the oracle composes and the port declares; a call the port declares that
// the oracle does not compose differs, a call the oracle composes that the port does not declare passes only by a line
// `call::<name>` the port owes or drops by a decision, held apart, never both; a line for a call the oracle does not
// compose is stale, and so is a dropped line for a call the port declares; an owed line for a call the port declares
// holds while it is compared on refusals alone (`lines.ts`, `owedAnswered`).
export function listed(
    oracle: readonly string[],
    port: readonly string[],
    owed: ReadonlySet<string>,
    dropped: ReadonlySet<string> = new Set(),
): { readonly compared: readonly string[]; readonly differences: readonly string[] } {
    const composed = new Set(oracle);
    const declared = new Set(port);
    return {
        compared: oracle.filter((call) => declared.has(call)),
        differences: [
            ...port
                .filter((call) => !composed.has(call))
                .map((call) => `the port declares ${call}, which the oracle does not compose`),
            ...oracle
                .filter((call) => !declared.has(call) && !owed.has(call) && !dropped.has(call))
                .map(
                    (call) =>
                        `the port does not declare ${call}, and no line of untranslated.txt owes it`,
                ),
            ...[...owed]
                .filter((call) => dropped.has(call))
                .map((call) => `untranslated.txt both owes and drops ${call}`),
            ...staleOf('owes', owed, composed, new Set()),
            ...staleOf('drops', dropped, composed, declared),
        ],
    };
}
