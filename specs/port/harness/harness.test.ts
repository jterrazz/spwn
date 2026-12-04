import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
    compare,
    listed,
    normalized,
    ownHome,
    settledAlike,
    tree,
} from '../__setup__/differential.ts';
import type { Side, Told } from '../__setup__/differential.ts';
import { frozen, recorded } from '../__setup__/frozen.ts';
import { owedAnswered } from '../__setup__/lines.ts';
import type { Asking } from '../__setup__/lines.ts';
import { declaredCalls, readersKernel } from '../__setup__/readers.ts';
import { heldTo } from '../__setup__/sum.ts';

const folders: string[] = [];

afterAll(() => {
    for (const folder of folders) {
        rmSync(folder, { force: true, recursive: true });
    }
});

function fixture(): string {
    const folder = mkdtempSync(join(tmpdir(), 'port-harness-'));
    folders.push(folder);
    return join(folder, 'oracle.json');
}

// value: an engine that answers each line from a table, and the files a table says it left.
function scripted(told: Readonly<Record<string, string>>, left: readonly string[] = []): Side {
    return {
        ask: async (line) => await Promise.resolve(told[line] ?? ''),
        end: async () => {
            await Promise.resolve();
        },
        left: () => left,
    };
}

const none = { left: new Set<string>(), lines: new Map<string, Told>() };
const status = '{"call":"engine.status","input":{}}';
const unknown = '{"call":"no.such","input":{}}';
const refusal = '{"failure":{"code":"call.unknown"}}\n';

function said(pid: string, since: string): string {
    return `{"answer":{"open":true,"pid":${pid},"since":${since},"socket":"/tmp/h/s"}}\n`;
}

describe('harness', () => {
    test('two engines that tell every line alike and leave the same files differ in nothing', async () => {
        // Given - the same answers and the same files on both sides
        const both = { [unknown]: refusal };
        const found = await compare(
            [unknown],
            scripted(both, ['a folder 700']),
            scripted(both, ['a folder 700']),
            none,
        );

        // Then - nothing differs, and the line is kept with both answers
        expect(found).toStrictEqual({
            differences: [],
            told: [{ line: unknown, oracle: refusal, port: refusal }],
        });
    });

    test('a line told otherwise fails naming its call, unless a row of the divergences writes that line', async () => {
        // Given - the port answering the unknown call with another code
        const oracle = scripted({ [unknown]: refusal });
        const port = scripted({ [unknown]: '{"failure":{"code":"call.other"}}\n' });
        const found = await compare([unknown], oracle, port, none);
        const letThrough = await compare([unknown], oracle, port, {
            left: new Set(),
            lines: new Map([
                [
                    unknown,
                    {
                        now: '{"failure":{"code":"call.other"}}',
                        oracle: '{"failure":{"code":"call.unknown"}}',
                    },
                ],
            ]),
        });

        // Then - named by its call with both answers, and let through by its row alone
        expect([found.differences, letThrough.differences]).toStrictEqual([
            [
                'no.such: the oracle told {"failure":{"code":"call.unknown"}}, the port told {"failure":{"code":"call.other"}}',
            ],
            [],
        ]);
    });

    test('a row lets through only the answers it writes, and fails once both engines agree or its line goes unasked', async () => {
        // Given - a row for the status whose cells are no answer, a port that breaks the status, and a row of a line both engines tell alike
        const oracle = scripted({ [status]: '{"answer":{"open":true}}\n', [unknown]: refusal });
        const broken = scripted({ [status]: '{"answer":{"open":false}}\n', [unknown]: refusal });
        const loose = await compare([status], oracle, broken, {
            left: new Set(),
            lines: new Map([[status, { now: 'y', oracle: 'x' }]]),
        });
        const agreed = await compare([unknown], oracle, oracle, {
            left: new Set(),
            lines: new Map([[unknown, { now: 'call.other', oracle: 'call.unknown' }]]),
        });
        const unasked = await compare([], oracle, oracle, {
            left: new Set(),
            lines: new Map([[unknown, { now: 'call.other', oracle: 'call.unknown' }]]),
        });

        // Then - the broken status fails though a row names its line, and both rows are stale
        expect([loose.differences, agreed.differences, unasked.differences]).toStrictEqual([
            [
                'engine.status: the oracle told {"answer":{"open":true}}, the port told {"answer":{"open":false}}, where its row writes the oracle telling x and the port y',
            ],
            [
                'no.such: a row lets it differ, and both engines told {"failure":{"code":"call.unknown"}}: the row is stale',
            ],
            [`a row lets ${unknown} differ, a line the differential never asked`],
        ]);
    });

    test('a call the port stops declaring fails unless a line owes it, and a line owed for a call the oracle does not compose is stale', () => {
        // Given - the reader's attack: the port drops `engine.quit` from what it declares; then a call declared and still owed, and a debt for a call no engine has
        const oracle = ['engine.quit', 'engine.status'];
        const dropped = listed(oracle, ['engine.status'], new Set());
        const owed = listed(oracle, ['engine.status'], new Set(['engine.quit']));
        const declaredOwed = listed(oracle, oracle, new Set(['engine.quit', 'no.such']));
        const added = listed(['engine.status'], ['engine.status', 'engine.extra'], new Set());

        // Then - the dropped call fails, an owed one is not compared, a declared one is compared while owed, and each stale line or stray call is named
        expect([dropped, owed, declaredOwed, added.differences]).toStrictEqual([
            {
                compared: ['engine.status'],
                differences: [
                    'the port does not declare engine.quit, and no line of untranslated.txt owes it',
                ],
            },
            { compared: ['engine.status'], differences: [] },
            {
                compared: ['engine.quit', 'engine.status'],
                differences: ['untranslated.txt owes no.such, which the oracle does not compose'],
            },
            ['the port declares engine.extra, which the oracle does not compose'],
        ]);
    });

    test('a call declared stays owed while it is compared on refusals alone, and its line is stale once an answer of the oracle is compared', () => {
        // Given - the reader's attack (T2-CORE-2D-2 read, finding 3): a call owed while compared on its refusal, then one owed while the oracle answered its built input, a line written for it, or a line recorded of it
        const refusal = '{"call":"ports.list","input":{}}';
        const answer = '{"call":"engine.status","input":{}}';
        const asked = new Map<string, readonly Asking[]>([
            [
                'ports.list',
                [
                    { kind: 'refusal', line: refusal },
                    { kind: 'unaccepted', line: refusal },
                    { kind: 'refused', line: refusal },
                    { kind: 'recorded-refusal', line: refusal },
                    { kind: 'held', line: refusal },
                ],
            ],
            ['engine.status', [{ kind: 'accepted', line: answer }]],
            ['engine.logs', [{ kind: 'written', line: answer }]],
            ['engine.quit', [{ kind: 'recorded', line: answer }]],
        ]);

        // Then - the call compared on refusals alone stays owed, and each call compared on an answer names its line stale
        expect([
            owedAnswered(new Set(['ports.list', 'no.such']), asked),
            owedAnswered(new Set(['engine.status', 'engine.logs', 'engine.quit']), asked),
        ]).toStrictEqual([
            [],
            [
                'untranslated.txt owes engine.status, which the differential compares on an answer of the oracle: the line is stale',
                'untranslated.txt owes engine.logs, which the differential compares on an answer of the oracle: the line is stale',
                'untranslated.txt owes engine.quit, which the differential compares on an answer of the oracle: the line is stale',
            ],
        ]);
    });

    test('a call dropped by a decision is held apart from one owed: not compared, named as dropped, and stale once declared', () => {
        // Given - `engine.quit` dropped by a decision, then declared while its line still drops it, then dropped and owed at once
        const oracle = ['engine.quit', 'engine.status'];
        const apart = listed(oracle, ['engine.status'], new Set(), new Set(['engine.quit']));
        const stale = listed(oracle, oracle, new Set(), new Set(['engine.quit']));
        const twice = listed(
            oracle,
            ['engine.status'],
            new Set(['engine.quit']),
            new Set(['engine.quit']),
        );

        // Then - the dropped call is neither compared nor missing, its line is stale once declared, and one call is not both owed and dropped
        expect([apart, stale.differences, twice.differences]).toStrictEqual([
            { compared: ['engine.status'], differences: [] },
            ['untranslated.txt drops engine.quit, which the port declares: the line is stale'],
            ['untranslated.txt both owes and drops engine.quit'],
        ]);
    });

    test('a file one engine left and the other did not fails, unless the port owes it', async () => {
        // Given - the oracle leaving its memory, the port a lock of its own
        const oracle = scripted({}, ['memory.db file 600']);
        const port = scripted({}, ['engine.lock file 600']);
        const found = await compare([], oracle, port, none);
        const owed = await compare([], oracle, port, {
            left: new Set(['memory.db', 'engine.lock']),
            lines: new Map(),
        });

        // Then - each side's file is named, and an owed file is let through
        expect([found.differences, owed.differences]).toStrictEqual([
            ['the oracle left memory.db file 600', 'the port left engine.lock file 600'],
            [],
        ]);
    });

    test('the kernel the readers of the declarations are handed throws where a process would end, and the run that asked goes on', () => {
        // Given - the readers' kernel asked to end the process with a refusal's code
        const ended = (): void => {
            readersKernel.self.exit(2);
        };

        // Then - it throws, carrying the code, and this proof is still running to judge it
        expect(ended).toThrow('the process was asked to end');
        expect(declaredCalls().has('engine.status')).toBe(true);
    });

    test('a path both engines leave otherwise passes only as its row pins the very entry of the port, its mode and its sum', async () => {
        // Given - both engines leaving the configuration of ssh with other bytes, the row pinning the port's, then another
        const path = '.local/state/spwn-next/ssh/config';
        const oracle = scripted({}, [`${path} file 600 aaaa`]);
        const port = scripted({}, [`${path} file 600 bbbb`]);
        const listed = { left: new Set([path]), lines: new Map<string, Told>() };
        const unpinned = await compare([], oracle, port, listed);
        const pinned = await compare([], oracle, port, {
            ...listed,
            pinned: new Map([[path, `${path} file 600 bbbb`]]),
        });
        const other = await compare([], oracle, scripted({}, [`${path} file 644 cccc`]), {
            ...listed,
            pinned: new Map([[path, `${path} file 600 bbbb`]]),
        });

        // Then - listed alone it fails, pinned it passes, and any other entry of the port fails, both sides named
        expect([unpinned.differences, pinned.differences, other.differences]).toStrictEqual([
            [`the oracle left ${path} file 600 aaaa`, `the port left ${path} file 600 bbbb`],
            [],
            [`the oracle left ${path} file 600 aaaa`, `the port left ${path} file 644 cccc`],
        ]);
    });

    test('an answer names its home as the recording does, and the status what no two engines share as it does', () => {
        // Given - a status told by an engine in its own home
        const told = normalized(
            status,
            '{"answer":{"open":true,"pid":4242,"since":"2026-12-02T03:00:00Z","socket":"/tmp/h/.local/state/spwn-next/engine.sock"}}\n',
            '/tmp/h',
        );

        // Then - the recording's own words
        expect(told).toBe(
            `{"answer":{"open":true,"pid":0,"since":"0001-01-01T00:00:00Z","socket":"${ownHome}/.local/state/spwn-next/engine.sock"}}\n`,
        );
    });

    test('a restart names the process it answers as the recording does, which no two engines share', () => {
        // Given - a restart told by an engine of its own process
        const told = normalized(
            '{"call":"engine.restart","input":{}}',
            '{"answer":{"pid":4242}}\n',
            '/tmp/h',
        );

        // Then - the recording's own words
        expect(told).toBe('{"answer":{"pid":0}}\n');
    });

    test('a status whose process or moment has no shape of its own is compared as it is told', () => {
        // Given - the reader's attack: a port telling a pid of no process and a moment that is no time
        const shaped = [
            ['-1', '"2026-12-02T03:00:00Z"'],
            ['"4242"', '"2026-12-02T03:00:00Z"'],
            ['4242', '"yesterday"'],
            ['4242', '"2026-12-02T03:00:00.123Z"'],
            ['4242', '"2026-13-45T03:00:00Z"'],
        ].map(([pid = '', since = '']) => normalized(status, said(pid, since), '/tmp/h'));

        // Then - each stays as told, its home alone written aside
        expect(shaped).toStrictEqual([
            said('-1', '"2026-12-02T03:00:00Z"').replace('/tmp/h', ownHome),
            said('"4242"', '"2026-12-02T03:00:00Z"').replace('/tmp/h', ownHome),
            said('4242', '"yesterday"').replace('/tmp/h', ownHome),
            said('4242', '"2026-12-02T03:00:00.123Z"').replace('/tmp/h', ownHome),
            said('4242', '"2026-13-45T03:00:00Z"').replace('/tmp/h', ownHome),
        ]);
    });

    test('an oracle recorded once answers frozen as it answered, and a line it was never asked as no answer', async () => {
        // Given - the oracle's answers recorded, then the same lines asked of the frozen fixture and of the port
        const file = fixture();
        const told = { [status]: '{"answer":{"open":true}}\n', [unknown]: refusal };
        const live = recorded(scripted(told, ['a folder 700']), file);
        const first = await compare(
            [status, unknown],
            live,
            scripted(told, ['a folder 700']),
            none,
        );
        live.keep();
        const again = await compare(
            [status, unknown],
            frozen(file),
            scripted(told, ['a folder 700']),
            none,
        );
        const added = '{"call":"engine.quit","input":{}}';
        const later = await compare(
            [added],
            frozen(file),
            scripted({ [added]: refusal }, ['a folder 700']),
            none,
        );

        // Then - the frozen oracle agrees with the port as the live one did, and refuses what it never answered
        expect([first.differences, again.differences, again.told]).toStrictEqual([
            [],
            [],
            first.told,
        ]);
        expect(later.differences).toStrictEqual([
            `engine.quit: the oracle told the frozen oracle was never asked ${added}, the port told {"failure":{"code":"call.unknown"}}`,
        ]);
    });

    test('a file left with the same path and mode and another content differs, its own home written aside', async () => {
        // Given - the reader's attack: the port leaving a file of other bytes where the oracle left its own; then two files that differ only by the home each names
        const homes = [fixture(), fixture(), fixture(), fixture()].map((one) =>
            one.replace(/\/oracle\.json$/u, ''),
        );
        const [theirs = '', ours = '', placedA = '', placedB = ''] = homes;
        writeFileSync(join(theirs, 'state.yaml'), 'open: true\n', { mode: 0o600 });
        writeFileSync(join(ours, 'state.yaml'), 'open: false\n', { mode: 0o600 });
        writeFileSync(join(placedA, 'socket.txt'), `${placedA}/engine.sock\n`, { mode: 0o600 });
        writeFileSync(join(placedB, 'socket.txt'), `${placedB}/engine.sock\n`, { mode: 0o600 });
        const other = await compare([], scripted({}, tree(theirs)), scripted({}, tree(ours)), none);
        const placed = await compare(
            [],
            scripted({}, tree(placedA)),
            scripted({}, tree(placedB)),
            none,
        );

        // Then - the other bytes are named on both sides, and the two homes are one
        expect([other.differences.length, placed.differences]).toStrictEqual([2, []]);
        expect(other.differences[0]).toMatch(
            /^the oracle left state\.yaml file 600 [0-9a-f]{64}$/u,
        );
    });

    test('a path the port owes excuses a file one side leaves alone, never a file both leave with other content, an empty lock among them', async () => {
        // Given - the reader's attack: the port appending to its lock where the oracle wrote its pid, the lock owed; then the lock the port leaves empty
        const homes = [fixture(), fixture(), fixture(), fixture()].map((one) =>
            one.replace(/\/oracle\.json$/u, ''),
        );
        const [theirs = '', appended = '', empty = '', pid = ''] = homes;
        writeFileSync(join(theirs, 'engine.lock'), '4242\n', { mode: 0o600 });
        writeFileSync(join(appended, 'engine.lock'), '4242\nappended', { mode: 0o600 });
        writeFileSync(join(empty, 'engine.lock'), '', { mode: 0o600 });
        writeFileSync(join(pid, 'engine.lock'), '99', { mode: 0o600 });
        const owing = { left: new Set(['engine.lock']), lines: new Map<string, Told>() };
        const against = async (port: string, allowed: typeof owing): Promise<readonly string[]> => {
            const { differences } = await compare(
                [],
                scripted({}, tree(theirs)),
                scripted({}, tree(port)),
                allowed,
            );
            return differences;
        };
        const attack = await against(appended, owing);
        const unmarked = await against(empty, owing);
        const unowed = await against(empty, none);
        const written = await against(pid, none);
        const found = [attack.length, unmarked.length, unowed.length, written];

        // Then - the appended lock and the empty one are named on both sides, owed or not, and a pid of any value is the pid
        expect(found).toStrictEqual([2, 2, 2, []]);
    });

    test('two engines that ran other programs, or left the kit in another state, differ', () => {
        // Given - the reader's attack: a port that runs a program the oracle never ran, or leaves the kit otherwise
        const oracle = { ran: ['systemctl --user status'], state: '{"files":{}}' };
        const ran = settledAlike(oracle, { ran: [], state: '{"files":{}}' });
        const state = settledAlike(oracle, { ran: oracle.ran, state: '{"files":{"a":1}}' });

        // Then - each is named with both sides, and the same world is no difference
        expect([ran, state, settledAlike(oracle, oracle)]).toStrictEqual([
            ['the oracle ran [systemctl --user status], the port ran []'],
            ['the oracle left the kit in {"files":{}}, the port in {"files":{"a":1}}'],
            [],
        ]);
    });

    test('a read of the hypervisor a row names is compared by presence, and every other run exactly, in order and in count', () => {
        // Given - the oracle asking its hypervisor's list three times where the port asks it once, the same changes made in the same order, then a port that never asks the address, one that creates twice, and one judged with no read named
        const reads = ['tart list', 'tart ip', 'tart get'];
        const oracle = {
            ran: [
                '/w/bin/tart list --format json',
                '/w/bin/tart create dev',
                '/w/bin/tart list --format json',
                '/w/bin/tart ip dev',
                '/w/bin/tart list --format json',
            ],
            state: '{}',
        };
        const port = {
            ran: ['/w/bin/tart list --format json', '/w/bin/tart create dev', '/w/bin/tart ip dev'],
            state: '{}',
        };
        const unasked = { ran: port.ran.slice(0, 2), state: '{}' };
        const twice = { ran: [...port.ran, '/w/bin/tart create dev'], state: '{}' };

        // Then - the reads are alike by presence; a read never asked, a change made twice, and the reads counted with no row each differ
        expect([
            settledAlike(oracle, port, reads),
            settledAlike(oracle, unasked, reads),
            settledAlike(oracle, twice, reads),
            settledAlike(oracle, port).length,
        ]).toStrictEqual([
            [],
            [
                'the oracle asked its hypervisor [/w/bin/tart ip dev; /w/bin/tart list --format json], the port asked [/w/bin/tart list --format json]',
            ],
            [
                'the oracle ran [/w/bin/tart create dev], the port ran [/w/bin/tart create dev; /w/bin/tart create dev]',
            ],
            1,
        ]);
    });

    test('a row of the settled world is stale once the port asks its reads as often as the oracle, or more often', () => {
        // Given - the oracle asking its list twice; the port asking it once, then twice as the oracle does, then three times
        const reads = ['tart list'];
        const list = '/w/bin/tart list --format json';
        const oracle = { ran: [list, list], state: '{}' };
        const asked = (count: number): { ran: readonly string[]; state: string } => ({
            ran: Array.from({ length: count }, () => list),
            state: '{}',
        });

        // Then - fewer passes; as often or more often, the row lets through a difference no engine makes, and is named
        expect([
            settledAlike(oracle, asked(1), reads),
            settledAlike(oracle, asked(2), reads),
            settledAlike(oracle, asked(3), reads),
        ]).toStrictEqual([
            [],
            [
                'a row of the settled world lets the reads [tart list] be asked fewer times by the port, which asked them 2 times where the oracle asked 2: the row is stale',
            ],
            [
                'a row of the settled world lets the reads [tart list] be asked fewer times by the port, which asked them 3 times where the oracle asked 2: the row is stale',
            ],
        ]);
    });

    test('a recording writes nothing as it ends, and an oracle or a fixture whose sum is not the one kept is refused', async () => {
        // Given - the reader's attack: a red run recorded, and another program standing for the oracle
        const file = fixture();
        const live = recorded(scripted({ [unknown]: refusal }), file);
        const red = await compare([unknown], live, scripted({ [unknown]: '' }), none);
        const kept = { fixture: 'f'.repeat(64), source: '0'.repeat(64) };

        // Then - the red run left no fixture, and each sum not kept is named
        expect([red.differences.length, existsSync(file)]).toStrictEqual([1, false]);
        expect([
            heldTo(kept, { source: '0'.repeat(64) }),
            heldTo(kept, { source: '1'.repeat(64) }),
            heldTo(kept, { fixture: 'e'.repeat(64) }),
        ]).toStrictEqual([
            [],
            [
                `the oracle's files sum to ${'1'.repeat(64)}, not to ${'0'.repeat(64)}, the sum of its Go at c4ea7bd6c`,
            ],
            [
                `the fixture sums to ${'e'.repeat(64)}, not to ${'f'.repeat(64)}, the sum its last recording kept`,
            ],
        ]);
    });
});
