import { realKernel } from '@spwn/core/engine/system';
import { bin } from '@spwn/test/bin';
import { packageData } from '@spwn/test/data';
import { macos, settled } from '@spwn/test/double';
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { declared as declaredBy } from '../../../app/engine/declared.ts';
import { operationsNamed } from '../../../app/engine/operations.ts';
import { addedOf, divergences, engines, readsOf, untranslated } from '../../__setup__/ledger.ts';
import { addedPlugins, storeOut } from '../../__setup__/store.ts';
import { fileSum, heldTo, sums } from '../../__setup__/sum.ts';
import { bytesFile, differingBytes, differingOf } from '../__setup__/bytes.ts';
import { compare, normalized, pathOf } from '../__setup__/differential.ts';
import type { Allowed, Side } from '../__setup__/differential.ts';
import { frozen, frozenCalls, frozenHeld, frozenSettled } from '../__setup__/frozen.ts';
import {
    askings,
    endingLast,
    judgedAskings,
    owedAnswered,
    watched,
    writtenAskings,
} from '../__setup__/lines.ts';
import type { Asking } from '../__setup__/lines.ts';
import { listed } from '../__setup__/listed.ts';
import { callBy, leftBy, storeBy } from '../__setup__/owing.ts';
import { published } from '../__setup__/published.ts';
import { recordings } from '../__setup__/recordings.ts';
import { settledAlike, settledWorld, tree } from '../__setup__/settled.ts';
import { answerOn, heldAlike, heldBy, opening, socketIn } from '../__setup__/socket.ts';
import { keptOwed, owedOut, unclocked } from '../__setup__/stores.ts';
import { acceptedFile, refusedCalls, refusedFile, writtenInputs } from '../__setup__/written.ts';

const root = resolve(import.meta.dir, '../../..');
const port = join(root, 'specs/port');

// value: the port's engine as `make port-differential` builds it for the system it runs on.
const program = join(root, '.artifacts/port/engine');
const compared = join(port, 'compared.txt');

// value: what the kept sums say of this run: the fixture the oracle's answers were frozen into.
const sumFile = join(port, 'oracle.sum');
const kept = sums(sumFile);

// value: the lines every engine is asked whatever it declares: a call no engine has, a line that is no JSON, a line
// with no call, and an input the status does not read.
const refusals = [
    '{"call":"no.such","input":{}}',
    'not a line of JSON',
    '{"input":{}}',
    '{"call":"engine.status","input":{"extra":true}}',
];

// value: the code each line of `refused.txt` expects the oracle to refuse it with, by the line asked.
function expectedCodes(): ReadonlyMap<string, string> {
    const { calls: byCall } = refusedCalls(readFileSync(join(root, refusedFile), 'utf8'));
    return new Map([...byCall.values()].flat().map((one) => [one.line, one.code]));
}

// value: the stores of the memory the port owes, each a line `store::<name>` of `untranslated.txt`.
function owedStores(): ReadonlySet<string> {
    const { lines } = untranslated(readFileSync(join(port, 'untranslated.txt'), 'utf8'));
    return new Set(
        lines.filter((one) => one.path === storeBy && one.dropped === '').map((one) => one.name),
    );
}

// value: the calls the oracle composed, read back from the fixture its answers are frozen in.
function oracleCalls(fixture: string): readonly string[] {
    return frozenCalls(fixture);
}

// invariant: an engine started for a differential runs from its home with that home and the PATH given alone, and
// what the proof adds, the oracle's mode the only variable told; it is open once its socket answers `opening`, waited
// on for at most twenty seconds, and it ends when its stdin closes.
async function started(
    command: readonly string[],
    on: { readonly home: string; readonly path: string },
    told: Readonly<Record<string, string>> = {},
): Promise<Side> {
    const engine = Bun.spawn([...command], {
        cwd: on.home,
        env: { ...told, HOME: on.home, PATH: on.path },
        stderr: 'pipe',
        stdin: 'pipe',
        stdout: 'ignore',
    });
    const socket = join(on.home, socketIn);
    let open = false;
    for (let tries = 0; tries < 200 && !open && engine.exitCode === null; tries += 1) {
        open = (await answerOn(socket, opening)) !== '';
        await Bun.sleep(open ? 0 : 100);
    }
    if (!open) {
        engine.kill();
        const said = await new Response(engine.stderr).text();
        throw new Error(`${command.join(' ')} never answered in ${on.home}: ${said}`);
    }
    return {
        ask: async (asking) => normalized(asking, await answerOn(socket, asking), on.home),
        end: async () => {
            await engine.stdin.end();
            await engine.exited;
        },
        left: () => tree(on.home),
    };
}

// value: what the differential lets differ: the lines a row of the two engines writes with both answers, the paths a
// row of the files left writes, and the files the port owes, each a line `differential::<path>` of `untranslated.txt`;
// and the entry of the port a row of the files left pins, for a path both engines leave.
function allowed(): Allowed {
    const { rows } = divergences(readFileSync(join(port, 'divergences.md'), 'utf8'));
    const owed = untranslated(readFileSync(join(port, 'untranslated.txt'), 'utf8')).lines;
    return {
        left: new Set([
            ...rows.flatMap((one) => (one.left === '' ? [] : [one.left])),
            ...owed.filter((one) => one.path === leftBy).map((one) => one.name),
        ]),
        lines: new Map(
            rows.flatMap((one) =>
                one.section === engines ? [[one.asked, { now: one.now, oracle: one.oracle }]] : [],
            ),
        ),
        pinned: new Map(
            rows.flatMap((one) =>
                one.left !== '' && one.now !== '' ? [[one.left, one.now] as const] : [],
            ),
        ),
    };
}

function at(entries: readonly string[], path: string): string {
    return entries.filter((one) => pathOf(one) === path).join('\n');
}

// value: the stand-in the fake systems kit builds for the engine's own `tart` in a bin: a program of the system it runs
// on, which answers each run by the bin's own `tart` (`packages/test/specs/oracle/engine/__setup__/own-tart.ts`).
const standIn = join(root, 'packages/test/specs/oracle/engine/__setup__/own-tart.ts');

// value: the places in a home an engine reads its own fleet from.
const ownProgram = '.local/share/spwn-next/tart/tart.app/Contents/MacOS/tart';
const ownSum = '.local/share/spwn-next/tart/tart.sum';

function laid(home: string, file: string, content: string | Uint8Array, bits: number): void {
    const path = join(home, file);
    mkdirSync(join(path, '..'), { mode: 0o700, recursive: true });
    writeFileSync(path, content, { mode: bits });
}

// invariant: each home of a differential is a Mac whose engine runs machines of its own: it holds the engine's own `tart`
// already placed, the kit's stand-in built once with its sum at its place, so both engines
// reach the bin's `tart` alike and neither fetches a release.
function owned(homes: readonly { readonly folder: string; readonly home: string }[]): void {
    const [first] = homes;
    if (first === undefined) {
        return;
    }
    const built = join(first.folder, 'own-tart');
    const build = Bun.spawnSync(
        [process.execPath, 'build', '--compile', standIn, '--outfile', built],
        { stderr: 'pipe', stdout: 'ignore' },
    );
    if (build.exitCode !== 0) {
        throw new Error(`the engine's own tart of a bin was not built: ${build.stderr.toString()}`);
    }
    const bytes = readFileSync(built);
    const summed = new Bun.CryptoHasher('sha256').update(bytes).digest('hex');
    for (const { home } of homes) {
        laid(home, ownProgram, bytes, 0o700);
        laid(home, ownSum, summed, 0o600);
    }
}

// value: each path let differ that no engine left otherwise this run: a row or a line that no longer holds.
function stale(
    left: ReadonlySet<string>,
    oracleLeft: readonly string[],
    portLeft: readonly string[],
): readonly string[] {
    return [...left].filter((path) => at(oracleLeft, path) === at(portLeft, path));
}

const fixture = join(import.meta.dir, '__fixtures__/oracle.json');

// value: the calls the port declares, read from the program's composition its shipped engine serves in a project, never
// asked of its socket, each with the document it declares it reads.
const handlers = declaredBy(
    realKernel((code) => {
        throw new Error('the process was asked to end', { cause: code });
    }),
).map((handler) => handler.meta());
const declared = handlers.map((meta) => meta.name);

// invariant: a compared call is asked every line the oracle's recording holds of it, every input written for it in
// `accepted.txt`, and an input built to be accepted and one to be refused from the document it declares; an input
// written for a call the differential does not compare is stale.
function askedOf(
    known: readonly string[],
    recording: ReturnType<typeof recordings>,
): {
    readonly asked: ReadonlyMap<string, readonly Asking[]>;
    readonly refused: readonly string[];
} {
    const written = writtenInputs(readFileSync(join(root, acceptedFile), 'utf8'));
    const byRefusal = refusedCalls(readFileSync(join(root, refusedFile), 'utf8'));
    const asked = new Map<string, readonly Asking[]>();
    const refused: string[] = [
        ...recording.refused,
        ...written.refused,
        ...byRefusal.refused,
        ...[...written.lines.keys(), ...byRefusal.calls.keys()]
            .filter((call) => !known.includes(call))
            .map(
                (call) =>
                    `accepted.txt or refused.txt writes a line of ${call}, a call the differential does not compare`,
            ),
    ];
    for (const call of known) {
        const meta = handlers.find((one) => one.name === call);
        if (meta !== undefined) {
            const made = askings(call, meta.reads, {
                lines: recording.lines,
                refusals: (byRefusal.calls.get(call) ?? []).map((one) => one.line),
                written: written.lines.get(call) ?? [],
            });
            const once = meta.watch
                ? watched(call, made.asked)
                : { asked: made.asked, refused: [] };
            asked.set(call, once.asked);
            refused.push(...made.refused, ...once.refused);
        }
    }
    return { asked, refused };
}

// value: each compared call's lines as the oracle judged them, and what it judged otherwise than the kinds say.
function judgedOf(
    asked: ReadonlyMap<string, readonly Asking[]>,
    told: readonly { readonly line: string; readonly oracle: string }[],
): {
    readonly asked: ReadonlyMap<string, readonly Asking[]>;
    readonly differences: readonly string[];
} {
    const oracle = (line: string): string => told.find((one) => one.line === line)?.oracle ?? '';
    const expected = expectedCodes();
    const judged = [...asked].map(([call, lines]): [string, ReturnType<typeof judgedAskings>] => [
        call,
        judgedAskings(call, lines, oracle, expected),
    ]);
    return {
        asked: new Map(judged.map(([call, one]) => [call, one.asked])),
        differences: judged.flatMap(([, one]) => one.differences),
    };
}

describe('differential', () => {
    afterEach(settled);

    test('the port answers every call it declares, and every refusal, as the oracle does, and leaves the same files', async () => {
        // Given - the oracle and the port each in a world of macOS whose engine runs machines of its own (amendment 71: the oracle runs in its tart mode for the differential; amendment 104: a Linux host is after the beta, so no world of Ubuntu is a host either engine serves), the port asked every call the oracle composes
        const fixtureSum = heldTo(kept, { fixture: fileSum(fixture) });
        const composed = oracleCalls(fixture);
        const held = { data: packageData() };
        const ours = await bin(macos, held);
        const theirs = await bin(macos, held);
        // invariant: each home is its owner's alone, as a real home is whatever the guest's umask: the port refuses any other
        chmodSync(ours.home, 0o700);
        chmodSync(theirs.home, 0o700);
        owned([ours, theirs]);
        const portSide = await started([program], ours);
        const callLines = untranslated(
            readFileSync(join(port, 'untranslated.txt'), 'utf8'),
        ).lines.filter((one) => one.path === callBy);
        const droppedCalls = new Set(
            callLines.filter((one) => one.dropped !== '').map((one) => one.name),
        );
        const owedCalls = new Set(
            callLines.filter((one) => one.dropped === '').map((one) => one.name),
        );
        const { rows } = divergences(readFileSync(join(port, 'divergences.md'), 'utf8'));
        const lists = listed(composed, declared, owedCalls, {
            added: new Set(addedOf(rows)),
            dropped: droppedCalls,
            program: [...declared, ...operationsNamed, ...published(root)],
        });
        const known = lists.compared;
        const told: Side = frozen(fixture);
        const owed = owedStores();
        const added = addedPlugins(root);
        const oracleSide: Side = {
            ask: async (line) => {
                const withoutOwed = owedOut(line, await told.ask(line), owed);
                return storeOut(line, unclocked(line, withoutOwed), added);
            },
            end: async () => {
                await told.end();
            },
            left: () => told.left(),
        };
        const lets = allowed();
        const perCall = askedOf(known, recordings(root));
        const lines = known.flatMap((call) => perCall.asked.get(call) ?? []);
        const asked = [
            ...new Set([
                opening,
                ...refusals,
                ...lines.filter((one) => one.kind !== 'held').map((one) => one.line),
            ]),
        ];
        const heldLines = lines.filter((one) => one.kind === 'held').map((one) => one.line);
        const oracleHeld = frozenHeld(fixture);
        const open = heldAlike(oracleHeld, await heldBy(join(ours.home, socketIn), heldLines));
        const refusing = new Set(
            lines
                .filter((one) => one.kind === 'refused' || one.kind === 'refusal')
                .map((one) => one.line),
        );
        const found = await compare(
            endingLast(
                [...asked, ...[...lets.lines.keys()].filter((one) => !asked.includes(one))],
                refusing,
            ),
            oracleSide,
            {
                ...portSide,
                ask: async (line) =>
                    storeOut(line, unclocked(line, await portSide.ask(line)), added),
            },
            lets,
        );
        const differing = differingOf(readFileSync(join(root, bytesFile), 'utf8'));
        const differences = [
            ...differing.refused,
            ...differingBytes(found.differences, differing.listed),
            ...keptOwed(found.told, owed),
        ];
        const unused = stale(lets.left, oracleSide.left(), portSide.left());
        const judged = judgedOf(perCall.asked, found.told);
        const paid = owedAnswered(owedCalls, judged.asked);
        const written = composed
            .map((call) =>
                known.includes(call)
                    ? `${call} compared\n${writtenAskings(judged.asked.get(call) ?? [])}`
                    : `${call} ${droppedCalls.has(call) ? 'dropped by a decision' : 'unknown to the port'}\n`,
            )
            .join('');
        const oursSettled = settledWorld(ours);
        const rowsText = readFileSync(join(port, 'divergences.md'), 'utf8');
        const rowsKept = divergences(rowsText).rows;
        const worlds = settledAlike(frozenSettled(fixture), oursSettled, readsOf(rowsKept));

        writeFileSync(
            join(root, '.artifacts/port/last-word.json'),
            JSON.stringify(
                {
                    fixtureSum,
                    refused: perCall.refused,
                    judged: judged.differences,
                    lists: lists.differences,
                    differences,
                    unused,
                    worlds,
                    open,
                    paid,
                    told: found.told,
                    written,
                },
                null,
                2,
            ),
        );

        // Then - nothing differs that no divergence lets through, every compared call was asked its recorded lines, its written inputs and its built ones, the oracle answered what is accepted and refused what is refused, every call the port does not declare is owed, the fixture is the one recorded, and the list of what is compared, with the lines each was asked, is the one kept
        expect([
            fixtureSum,
            perCall.refused,
            judged.differences,
            lists.differences,
            differences,
            unused,
            worlds,
            open,
            paid,
        ]).toStrictEqual([[], [], [], [], [], [], [], [], []]);
        expect(written).toBe(readFileSync(compared, 'utf8'));
        expect(composed.length).toBeGreaterThan(0);
    }, 300_000);
});
