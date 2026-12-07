import { realKernel } from '@spwn/core/engine/system';
import { bin } from '@spwn/test/bin';
import { packageData } from '@spwn/test/data';
import { macos, settled } from '@spwn/test/double';
import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { declared as declaredBy } from '../../../app/engine/declared.ts';
import { operationsNamed } from '../../../app/engine/operations.ts';
import { addedOf, divergences, readsOf, untranslated } from '../../__setup__/ledger.ts';
import { addedPlugins, storeOut } from '../../__setup__/store.ts';
import { fileSum, heldTo, keepSums } from '../../__setup__/sum.ts';
import { bytesFile, differingBytes, differingOf } from '../__setup__/bytes.ts';
import { compare } from '../__setup__/differential.ts';
import type { Side } from '../__setup__/differential.ts';
import { frozen, frozenHeld, frozenSettled, recorded } from '../__setup__/frozen.ts';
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
import { callBy } from '../__setup__/owing.ts';
import { published } from '../__setup__/published.ts';
import { recordings } from '../__setup__/recordings.ts';
import { settledAlike, settledWorld } from '../__setup__/settled.ts';
import { heldAlike, heldBy, opening, socketIn } from '../__setup__/socket.ts';
import { keptOwed, owedOut, unclocked } from '../__setup__/stores.ts';
import { acceptedFile, refusedCalls, refusedFile, writtenInputs } from '../__setup__/written.ts';
import {
    allowed,
    compared,
    expectedCodes,
    goOracle,
    kept,
    mode,
    oracleCalls,
    owedStores,
    owned,
    ownHypervisor,
    port,
    program,
    refusals,
    root,
    stale,
    started,
    sumFile,
} from './__setup__/engines.ts';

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
        const oracle = mode === 'frozen' ? '' : goOracle();
        const fixtureSum = heldTo(kept, mode === 'frozen' ? { fixture: fileSum(fixture) } : {});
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
        const live: Side =
            mode === 'frozen'
                ? frozen(fixture)
                : await started([oracle, 'internal', 'engine'], theirs, ownHypervisor);
        const recording = mode === 'record' ? recorded(live, fixture, composed) : undefined;
        const owed = owedStores();
        const added = addedPlugins(root);
        const told = recording ?? live;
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
        const oracleHeld =
            mode === 'frozen'
                ? frozenHeld(fixture)
                : await heldBy(join(theirs.home, socketIn), heldLines);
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
        const theirsSettled = settledWorld(theirs);
        const oursSettled = settledWorld(ours);
        const rowsText = readFileSync(join(port, 'divergences.md'), 'utf8');
        const rowsKept = divergences(rowsText).rows;
        const worlds = settledAlike(
            mode === 'frozen' ? frozenSettled(fixture) : theirsSettled,
            oursSettled,
            readsOf(rowsKept),
        );
        const green =
            [
                ...fixtureSum,
                ...perCall.refused,
                ...judged.differences,
                ...lists.differences,
                ...differences,
                ...unused,
                ...worlds,
                ...open,
                ...paid,
            ].length === 0;
        if (recording !== undefined && green) {
            writeFileSync(compared, written);
            recording.keep(theirsSettled, oracleHeld);
            keepSums(sumFile, { fixture: fileSum(fixture), source: kept.source });
        }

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
