import { createHash } from 'node:crypto';
import {
    existsSync,
    lstatSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    writeFileSync,
} from 'node:fs';
import { dirname, join, relative } from 'node:path';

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

// value: the home of an engine as a recording writes it (`app/specs/recorded_test.go`), so a place the engine names
// does not move from one engine to the other.
export const ownHome = '<home of the proof>';

// value: what two engines never share, said once: the process each runs as and the moment it started, which
// `engine.status` answers; each is written as the recording of the oracle writes it, with no process of its own.
const unshared: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
    'engine.status': { pid: 0, since: '0001-01-01T00:00:00Z' },
};

function document(text: string): unknown {
    try {
        return JSON.parse(text);
    } catch {
        return undefined;
    }
}

function field(of: unknown, name: string): unknown {
    return typeof of === 'object' && of !== null ? Reflect.get(of, name) : undefined;
}

// value: the call a line asks, or the empty name for a line that is no call.
export function called(line: string): string {
    const name = field(document(line), 'call');
    return typeof name === 'string' ? name : '';
}

// value: the code of the failure an answer tells, or the empty code for an answer.
export function failed(told: string): string {
    const failure = field(document(told.trim()), 'failure');
    const code = field(failure, 'code');
    return typeof code === 'string' ? code : '';
}

// value: the shape each field two engines never share must have before it is set aside: a process is a positive
// integer, a moment is RFC 3339 to the second.
const shapes: Readonly<Record<string, (value: unknown) => boolean>> = {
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

// value: what the differential lets differ: the lines a row writes with their two answers, and the paths the port owes.
export type Allowed = {
    readonly left: ReadonlySet<string>;
    readonly lines: ReadonlyMap<string, Told>;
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
                    : [`${name}: a row lets it differ, and both engines told ${port}: the row is stale`];
            }
            if (row !== undefined && row.oracle === oracle && row.now === port) {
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

// invariant: every line is asked of both engines in the same order, then both end and their homes are read; a line
// told otherwise is a difference unless a row of the divergences writes that very line with both answers as told,
// and the files left differ only where the port owes them, as `left` names.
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
    const owed = (one: string): boolean => allowed.left.has(pathOf(one));
    const onlyTheirs = theirs.filter((one) => !ours.includes(one) && !owed(one));
    const onlyOurs = ours.filter((one) => !theirs.includes(one) && !owed(one));
    const files = [
        ...onlyTheirs.map((one) => `the oracle left ${one}`),
        ...onlyOurs.map((one) => `the port left ${one}`),
    ];
    return { differences: [...answers, ...files], told };
}

// invariant: the calls compared are those the oracle composes and the port declares; a call the port declares that
// the oracle does not compose differs, a call the oracle composes that the port does not declare passes only by a line
// `call::<name>` the port owes, and such a line for a call the port declares, or the oracle does not compose, is stale.
export function listed(
    oracle: readonly string[],
    port: readonly string[],
    owed: ReadonlySet<string>,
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
                .filter((call) => !declared.has(call) && !owed.has(call))
                .map((call) => `the port does not declare ${call}, and no line of untranslated.txt owes it`),
            ...[...owed]
                .filter((call) => declared.has(call) || !composed.has(call))
                .map((call) =>
                    declared.has(call)
                        ? `untranslated.txt owes ${call}, which the port declares: the line is stale`
                        : `untranslated.txt owes ${call}, which the oracle does not compose`,
                ),
        ],
    };
}

// value: the sha256 of a file's bytes as an engine would read them in the recording's home: its home written as
// `ownHome`, so a file that names where it lives does not differ from one engine to the other.
function content(path: string, home: string): string {
    const bytes = readFileSync(path);
    const text = bytes.toString('latin1').replaceAll(home, ownHome);
    return createHash('sha256').update(text, 'latin1').digest('hex');
}

// value: every entry under a home once its engine ended: its path from the home, its kind and its mode, and for a file
// the sum of its content, sorted.
export function tree(home: string): readonly string[] {
    const found: string[] = [];
    const walk = (folder: string): void => {
        for (const name of readdirSync(folder)) {
            const path = join(folder, name);
            const stat = lstatSync(path);
            const kind = stat.isDirectory()
                ? 'folder'
                : stat.isSymbolicLink()
                  ? 'link'
                  : stat.isSocket()
                    ? 'socket'
                    : 'file';
            const sum = kind === 'file' ? ` ${content(path, home)}` : '';
            found.push(
                `${relative(home, path)} ${kind} ${(stat.mode % 0o1_0000).toString(8)}${sum}`,
            );
            if (stat.isDirectory()) {
                walk(path);
            }
        }
    };
    walk(home);
    return found.toSorted();
}

// value: where both engines answer in a home, as `core/kernel/configuration/place` draws it for each.
const socketIn = '.local/state/spwn-next/engine.sock';

// value: what one connection to a socket reads back to the line asked on it, until the engine closes it; nothing
// when no engine answers there.
async function asked(path: string, line: string): Promise<string> {
    const decoder = new TextDecoder();
    const ended = Promise.withResolvers<string>();
    let read = '';
    try {
        const socket = await Bun.connect({
            socket: {
                close: () => {
                    ended.resolve(read);
                },
                data: (_socket, chunk) => {
                    read += decoder.decode(chunk);
                },
                end: (one) => {
                    one.end();
                },
                error: () => {
                    ended.resolve(read);
                },
            },
            unix: path,
        });
        socket.write(`${line}\n`);
    } catch {
        return '';
    }
    return await ended.promise;
}

// value: the line every engine answers once it is open, which the differential waits on before it asks anything.
export const opening = '{"call":"engine.status","input":{}}';

// invariant: an engine started for a differential runs from its home with that home and the PATH given alone, and
// what the proof adds; it is open once its socket answers `opening`, waited on for at most twenty seconds, and it ends
// when its stdin closes.
export async function started(
    command: readonly string[],
    on: { readonly home: string; readonly path: string },
    adds: Readonly<Record<string, string>> = {},
): Promise<Side> {
    const engine = Bun.spawn([...command], {
        cwd: on.home,
        env: { ...adds, HOME: on.home, PATH: on.path },
        stderr: 'pipe',
        stdin: 'pipe',
        stdout: 'ignore',
    });
    const socket = join(on.home, socketIn);
    let open = false;
    for (let tries = 0; tries < 200 && !open && engine.exitCode === null; tries += 1) {
        open = (await asked(socket, opening)) !== '';
        await Bun.sleep(open ? 0 : 100);
    }
    if (!open) {
        engine.kill();
        const said = await new Response(engine.stderr).text();
        throw new Error(`${command.join(' ')} never answered in ${on.home}: ${said}`);
    }
    return {
        ask: async (line) => normalized(line, await asked(socket, line), on.home),
        end: async () => {
            await engine.stdin.end();
            await engine.exited;
        },
        left: () => tree(on.home),
    };
}

// value: what a world of fake systems kept of an engine once it ended: each program the engine ran, and the kit's last
// state, each with the world's folder and home written as the recording writes them.
export type Settled = { readonly ran: readonly string[]; readonly state: string };

// value: the folder of a world as a recording writes it.
export const ownWorld = '<world of the proof>';

// invariant: a world is read before it is closed: its kit's last state from `world.json`, then what its programs ran,
// each named with its home and its folder as the recording names them.
export function settled(world: {
    readonly close: () => { readonly ran: readonly string[] };
    readonly folder: string;
    readonly home: string;
}): Settled {
    const placed = (text: string): string =>
        text.replaceAll(world.home, ownHome).replaceAll(world.folder, ownWorld);
    const state = JSON.stringify(field(document(readFileSync(join(world.folder, 'world.json'), 'utf8')), 'state'));
    return { ran: world.close().ran.map(placed), state: placed(state) };
}

// invariant: two engines settle alike when they ran the same programs in the same order and left the kit in the same
// state.
export function settledAlike(oracle: Settled, port: Settled): readonly string[] {
    return [
        ...(oracle.ran.join('\n') === port.ran.join('\n')
            ? []
            : [`the oracle ran [${oracle.ran.join('; ')}], the port ran [${port.ran.join('; ')}]`]),
        ...(oracle.state === port.state
            ? []
            : [`the oracle left the kit in ${oracle.state}, the port in ${port.state}`]),
    ];
}

type Frozen = {
    readonly calls: readonly string[];
    readonly left: readonly string[];
    readonly settled: Settled;
    readonly told: Readonly<Record<string, string>>;
};

function texts(of: unknown): readonly string[] {
    return Array.isArray(of) ? of.filter((one) => typeof one === 'string') : [];
}

function thawed(fixture: string): Frozen {
    const read = document(readFileSync(fixture, 'utf8'));
    const told = field(read, 'told');
    const state = field(field(read, 'settled'), 'state');
    return {
        calls: texts(field(read, 'calls')),
        left: texts(field(read, 'left')),
        settled: {
            ran: texts(field(field(read, 'settled'), 'ran')),
            state: typeof state === 'string' ? state : '',
        },
        told:
            typeof told === 'object' && told !== null
                ? Object.fromEntries(
                      Object.entries(told).filter(
                          (one): one is [string, string] => typeof one[1] === 'string',
                      ),
                  )
                : {},
    };
}

// value: the calls the oracle composed when its answers were frozen, as the fixture keeps them.
export function frozenCalls(fixture: string): readonly string[] {
    return existsSync(fixture) ? thawed(fixture).calls : [];
}

// value: what the oracle's world kept when its answers were frozen; nothing ran and no state for a fixture that has none.
export function frozenSettled(fixture: string): Settled {
    return existsSync(fixture) ? thawed(fixture).settled : { ran: [], state: '' };
}

// value: a side recorded, which `keep` writes to its fixture, with what its world kept, once the run that asked it is
// judged green.
export type Recorded = Side & { readonly keep: (world?: Settled) => void };

// invariant: a side recorded answers as the side it wraps and writes nothing as it ends; `keep`, called once the
// comparison is green and never before, writes the calls the oracle composes, each line asked with its answer, the
// files left and what its world kept, to the fixture: the oracle's answers frozen, for the day its Go is gone.
export function recorded(side: Side, fixture: string, calls: readonly string[] = []): Recorded {
    const told: Record<string, string> = {};
    let left: readonly string[] = [];
    return {
        ask: async (line) => {
            const answer = await side.ask(line);
            told[line] = answer;
            return answer;
        },
        end: async () => {
            await side.end();
            left = side.left();
        },
        keep: (world = { ran: [], state: '' }) => {
            const kept: Frozen = { calls, left, settled: world, told };
            mkdirSync(dirname(fixture), { recursive: true });
            writeFileSync(fixture, `${JSON.stringify(kept, undefined, 4)}\n`);
        },
        left: () => side.left(),
    };
}

// invariant: a frozen oracle answers each line as the fixture recorded it, and a line it was never asked as no
// answer at all, so a line added after the Go is gone cannot pass for one the oracle answered.
export function frozen(fixture: string): Side {
    const kept = existsSync(fixture)
        ? thawed(fixture)
        : { calls: [], left: [], settled: { ran: [], state: '' }, told: {} };
    return {
        ask: async (line) =>
            await Promise.resolve(kept.told[line] ?? `the frozen oracle was never asked ${line}\n`),
        end: async () => {
            await Promise.resolve();
        },
        left: () => kept.left,
    };
}
