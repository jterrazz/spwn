import { realKernel } from '@spwn/core/engine/system';
import { readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { declared as declaredBy } from '../../../app/engine/declared.ts';
import { untranslated } from '../../__setup__/ledger.ts';
import { callBy } from '../__setup__/owing.ts';
import {
    bare,
    called,
    document,
    field,
    shapes,
    unshared,
    withoutOperations,
} from './__setup__/answers.ts';
import type { Told } from './__setup__/answers.ts';
import { compact, recordings } from './__setup__/recordings.ts';
import type { Recorded } from './__setup__/recordings.ts';
import { answerOn, opening, socketIn } from './__setup__/socket.ts';
import { recordedWorld } from './__setup__/world.ts';

const root = resolve(import.meta.dir, '../../..');
const port = join(root, 'specs/port');
const entry = join(import.meta.dir, '__setup__/engine.ts');
const homes: string[] = [];

// invariant: the kernel the readers of the port's declarations are handed throws where a process would end: a reader
// never ends the run that asked it, so a proof that reads the declarations is always judged (read finding 8).
const readersKernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// value: the name of every call the engine the port serves declares, read over the readers' kernel.
function declaredCalls(): ReadonlySet<string> {
    return new Set(declaredBy(readersKernel).map((handler) => handler.meta().name));
}

// value: the home of the proof as the recording writes it in an answer, its angle brackets escaped as Go's encoder
// escapes them.
const backslash = String.fromCodePoint(92);
const recordedHome = `${backslash}u003chome of the proof${backslash}u003e`;

// invariant: the port's answer is written as the recording writes the oracle's: its home as the recording's home, and
// each field no two engines share, once it has its shape, as the recording sets it, in place in the text; every other
// byte is the port's own.
function placed(line: string, told: string, home: string): string {
    let text = home === '' ? told.trim() : told.trim().replaceAll(home, recordedHome);
    const answer = field(document(text), 'answer');
    for (const [name, value] of Object.entries(unshared[called(line)] ?? {})) {
        const now = field(answer, name);
        if (shapes[name]?.(now) ?? false) {
            text = text.replace(
                `"${name}":${JSON.stringify(now)}`,
                `"${name}":${JSON.stringify(value)}`,
            );
        }
    }
    return text;
}

// invariant: a recorded line of a call the port declares is asked of the port's engine and passes when its answer,
// placed, is the recording's to the byte, or when a row of `differences.json` writes that very line with the recording's
// answer and the port's as told; a row whose line now matches, or is no line the engine was asked, is stale. A recorded
// line of a call the port does not declare, or declares and still owes, passes only when a line of `untranslated.txt` owes its call or drops it by a decision, and is counted as
// owed or as dropped, apart.
function replayed(given: {
    readonly answers: ReadonlyMap<string, string>;
    readonly declared: ReadonlySet<string>;
    readonly dropped?: ReadonlySet<string>;
    readonly lines: readonly Recorded[];
    readonly owed: ReadonlySet<string>;
    readonly rows: ReadonlyMap<string, Told>;
}): {
    readonly differences: readonly string[];
    readonly dropped: number;
    readonly owed: number;
    readonly replayed: number;
} {
    const dropped = given.dropped ?? new Set<string>();
    const answered = (one: Recorded): boolean =>
        given.declared.has(one.call) && !given.owed.has(one.call);
    const asked = given.lines.filter((one) => answered(one));
    const unasked = given.lines.filter((one) => !answered(one));
    const differences = [
        ...unasked
            .filter((one) => !given.owed.has(one.call) && !dropped.has(one.call))
            .map(
                (one) =>
                    `the recording asks ${one.asked}, a call the port neither declares, owes nor drops`,
            ),
        ...asked.flatMap((one) => {
            const told = given.answers.get(one.asked) ?? '';
            const oracle = compact(one.told);
            const row = given.rows.get(one.asked);
            if (bare(told) === bare(oracle)) {
                return row === undefined
                    ? []
                    : [
                          `${one.asked}: a row lets it differ, and the port told ${told}: the row is stale`,
                      ];
            }
            if (row?.oracle === oracle && bare(row.now) === bare(told)) {
                return [];
            }
            return [`${one.asked}: the recording holds ${oracle}, the port's engine told ${told}`];
        }),
        ...[...given.rows.keys()]
            .filter((line) => !asked.some((one) => one.asked === line))
            .map(
                (line) =>
                    `a row of the recordings lets ${line} differ, a line the replay never asked`,
            ),
    ];
    return {
        differences,
        dropped: unasked.filter((one) => dropped.has(one.call)).length,
        owed: unasked.filter((one) => given.owed.has(one.call)).length,
        replayed: asked.length,
    };
}

afterAll(() => {
    for (const home of homes) {
        rmSync(home, { force: true, recursive: true });
    }
});

const status: Recorded = {
    asked: opening,
    call: 'engine.status',
    told: `{"answer":{"open":true,"pid":0,"since":"0001-01-01T00:00:00Z","socket":"${recordedHome}/s"}}`,
};
const stop: Recorded = {
    asked: '{"call":"machines.stop","input":{},"target":"dev"}',
    call: 'machines.stop',
    told: '{"failure":{"code":"confirmation.needed"}}',
};

// value: what the oracle's recording makes before the desktop asks (`recorded_test.go`): `dev` and `lab` made from the
// image `base`, `dev` started, then three beats of the clock on `dev`, each sampling it once.
const madeFirst = [
    '{"call":"machines.create","input":{"name":"dev","image":"base"}}',
    '{"call":"machines.create","input":{"name":"lab","image":"base"}}',
    '{"call":"machines.start","input":{"name":"dev"}}',
    '{"call":"engine.beat","input":{"machine":"dev"}}',
    '{"call":"engine.beat","input":{"machine":"dev"}}',
    '{"call":"engine.beat","input":{"machine":"dev"}}',
];

// value: the last line an engine wrote back on a connection, its operation lines dropped, as the recording keeps it.
function lastLine(told: string): string {
    return withoutOperations(told).trim().split('\n').at(-1) ?? '';
}

// invariant: the port's engine is asked in the recording's world: the shipped program composed with the recording's
// clock (`__setup__/engine.ts`), run by the Bun of the proof in that world's home and its project's folder, the
// machines made and `dev` sampled as the recording made them, each refusal of that making failing the proof; then each
// line is asked on a connection of its own, in the recording's order, and its last line kept. The engine ends with its
// stdin.
async function engineAnswers(lines: readonly string[]): Promise<ReadonlyMap<string, string>> {
    const world = recordedWorld();
    homes.push(dirname(world.home));
    const engine = Bun.spawn([process.execPath, entry], {
        cwd: world.project,
        env: { HOME: world.home },
        stderr: 'pipe',
        stdin: 'pipe',
        stdout: 'ignore',
    });
    const socket = join(world.home, socketIn);
    let open = false;
    for (let tries = 0; tries < 200 && !open && engine.exitCode === null; tries += 1) {
        open = (await answerOn(socket, opening)) !== '';
        await Bun.sleep(open ? 0 : 50);
    }
    if (!open) {
        engine.kill();
        throw new Error(`the engine never answered: ${await new Response(engine.stderr).text()}`);
    }
    for (const line of madeFirst) {
        const told = lastLine(await answerOn(socket, line));
        if (!told.startsWith('{"answer":')) {
            engine.kill();
            throw new Error(`the recording's world was not made: ${line} told ${told}`);
        }
    }
    const answers = new Map<string, string>();
    for (const line of lines) {
        const told = lastLine(await answerOn(socket, line));
        answers.set(line, placed(line, told, world.home));
    }
    await engine.stdin.end();
    await engine.exited;
    return answers;
}

function ledgerText(name: string): string {
    return readFileSync(join(port, name), 'utf8');
}

type Row = { readonly asked: string; readonly now: string; readonly recorded: string };

function isRow(one: unknown): one is Row {
    return ['asked', 'by', 'now', 'recorded'].every((name) => typeof field(one, name) === 'string');
}

function rowsOf(text: string): ReadonlyMap<string, Told> {
    const rows = document(text);
    if (!Array.isArray(rows) || !rows.every(isRow)) {
        throw new Error('differences.json is not a list of rows');
    }
    return new Map(rows.map((one) => [one.asked, { now: one.now, oracle: one.recorded }]));
}

describe('replay', () => {
    test('a recorded line the port answers as the recording holds passes, and one it answers otherwise is named', () => {
        // Given - the status told as recorded, then told with another socket
        const given = {
            declared: new Set(['engine.status']),
            lines: [status],
            owed: new Set<string>(),
            rows: new Map<string, Told>(),
        };
        const alike = replayed({ ...given, answers: new Map([[opening, status.told]]) });
        const other = `{"answer":{"open":true,"pid":0,"since":"0001-01-01T00:00:00Z","socket":"${recordedHome}/t"}}`;
        const unlike = replayed({ ...given, answers: new Map([[opening, other]]) });

        // Then - the first passes, the second names both answers
        expect([alike, unlike]).toStrictEqual([
            { differences: [], dropped: 0, owed: 0, replayed: 1 },
            {
                differences: [
                    `${opening}: the recording holds ${status.told}, the port's engine told ${other}`,
                ],
                dropped: 0,
                owed: 0,
                replayed: 1,
            },
        ]);
    });

    test('a recorded line of a call the port declares and still owes is counted owed and never asked', () => {
        // Given - a line of machines.stop, which the port declares, its call owed; then the same, owed by no line
        const given = {
            answers: new Map([[stop.asked, '{"failure":{"code":"machine.no-machine"}}']]),
            declared: new Set(['engine.status', 'machines.stop']),
            lines: [stop],
            owed: new Set(['machines.stop']),
            rows: new Map<string, Told>(),
        };

        // Then - owed, it is counted owed and its answer is never judged; owed by no line, it differs
        expect([replayed(given), replayed({ ...given, owed: new Set() })]).toStrictEqual([
            { differences: [], dropped: 0, owed: 1, replayed: 0 },
            {
                differences: [
                    `${stop.asked}: the recording holds {"failure":{"code":"confirmation.needed"}}, the port's engine told {"failure":{"code":"machine.no-machine"}}`,
                ],
                dropped: 0,
                owed: 0,
                replayed: 1,
            },
        ]);
    });

    test('a row of the recordings lets through only the answers it writes, and is stale once they agree or its line goes unasked', () => {
        // Given - a row writing the port's other answer, then the same row with the answers alike, then a row of a line never asked
        const other = '{"answer":{"open":false}}';
        const given = {
            declared: new Set(['engine.status']),
            lines: [status],
            owed: new Set<string>(),
        };
        const lets = replayed({
            ...given,
            answers: new Map([[opening, other]]),
            rows: new Map([[opening, { now: other, oracle: status.told }]]),
        });
        const stale = replayed({
            ...given,
            answers: new Map([[opening, status.told]]),
            rows: new Map([[opening, { now: other, oracle: status.told }]]),
        });
        const unasked = replayed({
            ...given,
            answers: new Map([[opening, status.told]]),
            rows: new Map([[stop.asked, { now: other, oracle: stop.told }]]),
        });

        // Then - the first passes, the two others are named
        expect([lets.differences, stale.differences, unasked.differences]).toStrictEqual([
            [],
            [
                `${opening}: a row lets it differ, and the port told ${status.told}: the row is stale`,
            ],
            [`a row of the recordings lets ${stop.asked} differ, a line the replay never asked`],
        ]);
    });

    test('a recorded line of a call the port does not declare passes only when its call is owed or dropped, each counted apart', () => {
        // Given - a line of machines.stop, owed, then dropped by a decision, then neither
        const given = {
            answers: new Map<string, string>(),
            declared: new Set(['engine.status']),
            lines: [stop],
            rows: new Map<string, Told>(),
        };

        // Then - owed, it is counted as owed; dropped, as dropped; neither, it is named
        expect([
            replayed({ ...given, owed: new Set(['machines.stop']) }),
            replayed({ ...given, dropped: new Set(['machines.stop']), owed: new Set() }),
            replayed({ ...given, owed: new Set() }),
        ]).toStrictEqual([
            { differences: [], dropped: 0, owed: 1, replayed: 0 },
            { differences: [], dropped: 1, owed: 0, replayed: 0 },
            {
                differences: [
                    `the recording asks ${stop.asked}, a call the port neither declares, owes nor drops`,
                ],
                dropped: 0,
                owed: 0,
                replayed: 0,
            },
        ]);
    });

    test('the last line of a connection is read past its operation lines, and one that told them alone told no answer', () => {
        // Given - an act that told its operation then failed, and one whose connection ended after its operation line alone
        const operation =
            '{"operation":{"by":"owner","call":"images.update","cancellable":true,"id":"0f3a","label":"Fetching base","started":0,"state":"queued","steps":[],"target":{"kind":"image","name":"base"}}}';
        const failure = '{"failure":{"code":"image.no-image"}}';

        // Then - the failure is the line kept, and the operation alone keeps none
        expect([lastLine(`${operation}\n${failure}\n`), lastLine(`${operation}\n`)]).toStrictEqual([
            failure,
            '',
        ]);
    });

    test('an answer is placed in the recording home, its process and moment set as the recording sets them, and nothing else moved', () => {
        // Given - a status told by an engine in its own home, and one whose process has no shape of its own
        const told =
            '{"answer":{"open":true,"pid":4242,"since":"2026-12-02T07:00:00Z","socket":"/tmp/rX/.local/state/spwn-next/engine.sock"}}\n';
        const shapeless = told.replace('4242', '-1');

        // Then - the first is the recording's form to the byte, the second keeps its process as told
        expect([
            placed(opening, told, '/tmp/rX'),
            placed(opening, shapeless, '/tmp/rX'),
        ]).toStrictEqual([
            `{"answer":{"open":true,"pid":0,"since":"0001-01-01T00:00:00Z","socket":"${recordedHome}/.local/state/spwn-next/engine.sock"}}`,
            `{"answer":{"open":true,"pid":-1,"since":"0001-01-01T00:00:00Z","socket":"${recordedHome}/.local/state/spwn-next/engine.sock"}}`,
        ]);
    });

    test('the recordings of the oracle are replayed against the port engine itself, byte for byte or by a row of the recordings', async () => {
        // Given - the recording the oracle's test writes, every line of a call the port declares asked of the engine of this tree
        const kept = recordings(root);
        const declared = declaredCalls();
        const callLines = untranslated(ledgerText('untranslated.txt')).lines.filter(
            (one) => one.path === callBy,
        );
        const owedCalls = new Set(
            callLines.filter((one) => one.dropped === '').map((one) => one.name),
        );
        const answers = await engineAnswers(
            kept.lines
                .filter((one) => declared.has(one.call) && !owedCalls.has(one.call))
                .map((one) => one.asked),
        );
        const found = replayed({
            answers,
            declared,
            dropped: new Set(callLines.filter((one) => one.dropped !== '').map((one) => one.name)),
            lines: kept.lines,
            owed: owedCalls,
            rows: rowsOf(ledgerText('replay/differences.json')),
        });

        // Then - the recording is read whole, every line is replayed, owed or dropped, and none differs that no row lets through
        expect([kept.refused, found.differences]).toStrictEqual([[], []]);
        expect(found.replayed + found.owed + found.dropped).toBe(kept.lines.length);
        expect(found.replayed).toBeGreaterThan(0);
    }, 60_000);
});
