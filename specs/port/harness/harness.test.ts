import { compare, listed } from '../__setup__/differential.ts';
import { owedAnswered } from '../__setup__/lines.ts';
import type { Asking } from '../__setup__/lines.ts';
import { declaredCalls, readersKernel } from '../__setup__/readers.ts';
import { none, refusal, scripted, status, unknown } from './__setup__/scripted.ts';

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
});
