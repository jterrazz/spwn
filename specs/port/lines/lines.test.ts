import { wire } from '@spwn/core/kernel/schema/schema';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import {
    askedUnanswered,
    askings,
    built,
    comparedOf,
    judgedAskings,
    refusedCalls,
    writtenAskings,
    writtenInputs,
} from '../__setup__/lines.ts';
import type { Asking } from '../__setup__/lines.ts';
import { oracleFile } from '../__setup__/oracle.ts';
import { compact, recordings } from '../__setup__/recordings.ts';
import type { Recorded } from '../__setup__/recordings.ts';

// value: the oracle's test that writes the recording, wherever the Go stands.
const recordedTest = oracleFile('app/specs/recorded_test.go');

const root = resolve(import.meta.dir, '../../..');
const folders: string[] = [];

afterAll(() => {
    for (const folder of folders) {
        rmSync(folder, { force: true, recursive: true });
    }
});

function lay(files: Readonly<Record<string, string>>): string {
    const folder = mkdtempSync(join(tmpdir(), 'port-lines-'));
    folders.push(folder);
    for (const [path, text] of Object.entries(files)) {
        mkdirSync(dirname(join(folder, path)), { recursive: true });
        writeFileSync(join(folder, path), text);
    }
    return folder;
}

const recorder = [
    'const recording = "app/desktop/specs/pages/engine.json"',
    'var askings = []struct{}{',
    '\t{call: "machines.stop", input: `{}`, target: "dev"},',
    '\t{call: "engine.status", input: `{}`},',
    '}',
    '',
].join('\n');

const recordingText = `[
    {
        "call": "machines.stop",
        "input": {},
        "target": "dev",
        "told": {
            "failure": { "code": "confirmation.needed", "says": "a \\u003cword\\u003e, \\"quoted\\"" }
        }
    },
    {
        "call": "engine.status",
        "input": {},
        "told": { "answer": { "open": true } }
    }
]
`;

// value: the escapes Go writes in an answer, each spelled with its backslash, built rather than written in a template.
const backslash = String.fromCodePoint(92);
const lt = `${backslash}u003c`;
const gt = `${backslash}u003e`;
const quote = `${backslash}"`;

const stopped: Recorded = {
    asked: '{"call":"machines.stop","input":{},"target":"dev"}',
    call: 'machines.stop',
    told: `{"failure":{"code":"confirmation.needed","says":"a ${lt}word${gt}, ${quote}quoted${quote}"}}`,
};

// value: the repair the differential and the layer say of a call compared on no line the oracle answered.
const repair =
    'write an accepted input in `specs/port/accepted.txt`, or the call in `specs/port/refused.txt` when no empty home accepts it';

// value: what the layer says of `machines.show` compared on the lines given.
function unanswered(judged: readonly Asking[]): readonly string[] {
    return askedUnanswered(['machines.show'], new Map([['machines.show', judged]]));
}

describe('lines', () => {
    test('a compared call is asked its recorded lines, its written inputs, then an input built to be accepted and one to be refused', () => {
        // Given - a call that reads a machine and a list of names, recorded twice, one input written for it
        const reads = wire.document('', { machine: wire.text(), names: wire.list(wire.text()) });
        const written = '{"call":"machines.show","input":{"machine":"dev","names":[]}}';
        const recorded: readonly Recorded[] = [
            {
                asked: '{"call":"machines.show","input":{"machine":"dev"}}',
                call: 'machines.show',
                told: '',
            },
            { asked: '{"call":"engine.status","input":{}}', call: 'engine.status', told: '' },
            {
                asked: '{"call":"machines.show","input":{"machine":"spwn","names":["spwn"]}}',
                call: 'machines.show',
                told: '',
            },
        ];

        // Then - each kind listed in its order, a line both recorded and built listed under both
        expect(
            askings('machines.show', reads, { lines: recorded, written: [written] }),
        ).toStrictEqual({
            asked: [
                { kind: 'recorded', line: '{"call":"machines.show","input":{"machine":"dev"}}' },
                {
                    kind: 'recorded',
                    line: '{"call":"machines.show","input":{"machine":"spwn","names":["spwn"]}}',
                },
                { kind: 'written', line: written },
                {
                    kind: 'accepted',
                    line: '{"call":"machines.show","input":{"machine":"spwn","names":["spwn"]}}',
                },
                {
                    kind: 'refused',
                    line: '{"call":"machines.show","input":{"machine":"spwn","names":["spwn"],"undeclared":true}}',
                },
            ],
            refused: [],
        });
    });

    test('the oracle judges the inputs: a built input it refuses compares nothing, and a refusal alone stops the call', () => {
        // Given - the reader's case: a call whose built input the oracle refuses ("no machine spwn") and that has no other line; then the same call with an input written that the oracle answers; then a refusal built the oracle answers
        const { asked } = askings('machines.show', wire.document('', { machine: wire.text() }), {
            lines: [],
            written: [],
        });
        const noMachine = '{"failure":{"code":"machine.unknown","subject":"spwn"}}\n';
        const refusing = judgedAskings('machines.show', asked, () => noMachine);
        const written = '{"call":"machines.show","input":{"machine":"dev"}}';
        const rescued = judgedAskings(
            'machines.show',
            [{ kind: 'written', line: written }, ...asked],
            (line) => (line === written ? '{"answer":{"name":"dev"}}\n' : noMachine),
        );
        const lax = judgedAskings(
            'machines.show',
            asked.filter((one) => one.kind === 'refused'),
            () => '{"answer":{}}\n',
        );

        // Then - the first is a difference and compared on no answered input; the written input carries the call; a refusal answered is named
        expect(refusing.differences).toStrictEqual([
            `the oracle refuses the input built for machines.show, {"call":"machines.show","input":{"machine":"spwn"}}: ${noMachine.trim()}; ${repair}`,
        ]);
        expect(
            askedUnanswered(['machines.show'], new Map([['machines.show', refusing.asked]])),
        ).toStrictEqual([
            `the differential compares machines.show on no line the oracle answered: ${repair}`,
        ]);
        expect([
            rescued.differences,
            askedUnanswered(['machines.show'], new Map([['machines.show', rescued.asked]])),
        ]).toStrictEqual([[], []]);
        expect(lax.differences).toStrictEqual([
            'the oracle answers the input built for machines.show to be refused, {"call":"machines.show","input":{"machine":"spwn","undeclared":true}}: {"answer":{}}',
        ]);
    });

    test('a call refused.txt lists is compared on its refusal, and a listing the oracle answers is stale', () => {
        // Given - a call no empty home accepts, its built input refused by the oracle, then the same call answered
        const { asked } = askings('needs.show', wire.document('', { id: wire.text() }), {
            lines: [],
            written: [],
        });
        const noNeed = '{"failure":{"code":"findings.no-need","subject":"spwn"}}\n';
        const refusing = judgedAskings('needs.show', asked, () => noNeed, true);
        const answering = judgedAskings('needs.show', asked, (line) =>
            line.includes('undeclared') ? noNeed : '{"answer":{"id":"spwn"}}\n',
        );
        const stale = judgedAskings(
            'needs.show',
            asked,
            (line) => (line.includes('undeclared') ? noNeed : '{"answer":{"id":"spwn"}}\n'),
            true,
        );

        // Then - the refusal is the line it is compared on, and the layer holds it compared; answered, it compares as ever, and its listing is stale
        expect([
            refusing.differences,
            refusing.asked.map((one) => one.kind),
            askedUnanswered(['needs.show'], new Map([['needs.show', refusing.asked]])),
            answering.differences,
        ]).toStrictEqual([[], ['refusal', 'refused'], [], []]);
        expect(stale.differences).toStrictEqual([
            'refused.txt lists needs.show as no empty home accepts it, and the oracle answers {"call":"needs.show","input":{"id":"spwn"}}: {"answer":{"id":"spwn"}}',
        ]);
    });

    test('refused.txt is read whole: a call and why, or the line is refused', () => {
        // Given - a sound listing, a call with no reason, and a line that names no call
        const read = refusedCalls('needs.show nothing needs the owner\nneeds.fix\nnot a call why\n');

        // Then - the one sound call listed, the two others refused by their line
        expect([[...read.calls], read.refused]).toStrictEqual([
            ['needs.show'],
            [
                'refused.txt:2: `needs.fix` is no `<call> <why>`',
                'refused.txt:3: `not a call why` is no `<call> <why>`',
            ],
        ]);
    });

    test('a recorded line the oracle answers carries a call whose built input it refuses, and one it refuses does not', () => {
        // Given - the re-reader's case: machines.show recorded once, its built input refused by the oracle; the recorded line answered, then refused
        const recordedLine = '{"call":"machines.show","input":{"machine":"dev"}}';
        const { asked } = askings('machines.show', wire.document('', { machine: wire.text() }), {
            lines: [{ asked: recordedLine, call: 'machines.show', told: '' }],
            written: [],
        });
        const noMachine = '{"failure":{"code":"machine.unknown","subject":"spwn"}}\n';
        const answeredRecording = judgedAskings('machines.show', asked, (line) =>
            line === recordedLine ? '{"answer":{"name":"dev"}}\n' : noMachine,
        );
        const refusedRecording = judgedAskings('machines.show', asked, () => noMachine);

        // Then - answered, the call is compared at the differential and at the layer alike; refused, both name it
        expect([answeredRecording.differences, unanswered(answeredRecording.asked)]).toStrictEqual([
            [],
            [],
        ]);
        expect([
            refusedRecording.asked.map((one) => one.kind),
            refusedRecording.differences.length,
            unanswered(refusedRecording.asked),
        ]).toStrictEqual([
            ['recorded-refusal', 'unaccepted', 'refused'],
            1,
            [
                'the differential compares machines.show on no line the oracle answered: write an accepted input in `specs/port/accepted.txt`',
            ],
        ]);
    });

    test('a call that reads nothing is accepted on `{}` only when the oracle answers it, and an input written is read from accepted.txt', () => {
        // Given - a call that reads no input, the oracle answering `{}` and refusing the extra key; then a file of written inputs with one malformed line
        const { asked } = askings('engine.status', wire.document('', {}), {
            lines: [],
            written: [],
        });
        const judged = judgedAskings('engine.status', asked, (line) =>
            line.includes('undeclared')
                ? '{"failure":{"code":"call.bad-input"}}\n'
                : '{"answer":{"open":true}}\n',
        );
        const read = writtenInputs('machines.show {"machine":"dev"}\nmachines.show not json\n');

        // Then - accepted and refused, nothing differs; the file gives the line of its call and names the malformed one
        expect([judged.asked.map((one) => one.kind), judged.differences]).toStrictEqual([
            ['accepted', 'refused'],
            [],
        ]);
        expect([[...read.lines], read.refused]).toStrictEqual([
            [['machines.show', ['{"call":"machines.show","input":{"machine":"dev"}}']]],
            ['accepted.txt:2: `machines.show not json` is no `<call> <input as a JSON document>`'],
        ]);
    });

    test('the key a refused input adds is one no field bears, and a form no value is built of is named', () => {
        // Given - a call whose field is named as the refused key would be, and one that reads a number
        const named = built('a.b', wire.document('', { Undeclared: wire.text() }));
        const numbered = built('a.c', wire.document('', { count: wire.number() }));

        // Then - the key moves aside, and the number is said
        expect(named).toStrictEqual({
            accepted: '{"call":"a.b","input":{"Undeclared":"spwn"}}',
            refused: '{"call":"a.b","input":{"Undeclared":"spwn","undeclared-again":true}}',
        });
        expect(numbered).toBe(
            'no input of a.c is built: it reads a number, which the differential builds no value of',
        );
    });

    test('a recording is read as the oracle wrote it: each line asked in its fields order, its answer to the byte', () => {
        // Given - a recording of two lines, the test that writes it asking the same two calls
        const read = recordings(
            lay({
                'app/desktop/specs/pages/engine.json': recordingText,
                [recordedTest]: recorder,
            }),
        );

        // Then - the two lines, the escapes of the oracle's answer kept and its indentation gone
        expect(read).toStrictEqual({
            lines: [
                stopped,
                {
                    asked: '{"call":"engine.status","input":{}}',
                    call: 'engine.status',
                    told: '{"answer":{"open":true}}',
                },
            ],
            refused: [],
        });
    });

    test('a recording the test does not write, or whose lines are not the calls the test asks, is refused', () => {
        // Given - the test asking its calls in the other order, then naming another file
        const swapped = recordings(
            lay({
                'app/desktop/specs/pages/engine.json': recordingText,
                [recordedTest]: recorder.replace(
                    '\t{call: "machines.stop", input: `{}`, target: "dev"},\n\t{call: "engine.status", input: `{}`},',
                    '\t{call: "engine.status", input: `{}`},\n\t{call: "machines.stop", input: `{}`, target: "dev"},',
                ),
            }),
        );
        const elsewhere = recordings(
            lay({
                'app/desktop/specs/pages/engine.json': recordingText,
                [recordedTest]: recorder.replace('pages/engine.json', 'pages/other.json'),
            }),
        );

        // Then - each is named
        expect([swapped.refused, elsewhere.refused]).toStrictEqual([
            [
                `app/desktop/specs/pages/engine.json holds 2 lines of machines.stop, engine.status, where ${recordedTest} asks 2: engine.status, machines.stop`,
            ],
            [
                `${recordedTest} writes app/desktop/specs/pages/other.json, not app/desktop/specs/pages/engine.json`,
            ],
        ]);
    });

    test('the recording of this tree is the one its test writes, every line read', () => {
        // Given - the tree's own recording
        const read = recordings(root);

        // Then - read whole, and the status recorded as the oracle answered it in the recording's home
        expect(read.refused).toStrictEqual([]);
        expect(read.lines).toHaveLength(31);
        expect(read.lines.find((one) => one.call === 'engine.status')).toStrictEqual({
            asked: '{"call":"engine.status","input":{}}',
            call: 'engine.status',
            told: `{"answer":{"open":true,"pid":0,"since":"0001-01-01T00:00:00Z","socket":"${lt}home of the proof${gt}/.local/state/spwn-next/engine.sock"}}`,
        });
    });

    test('compared.txt is read back as written: each compared call with its lines, another call with none', () => {
        // Given - one call compared on two lines, one unknown to the port
        const text = `a.b compared\n${writtenAskings([
            { kind: 'recorded', line: '{"call":"a.b","input":{}}' },
            { kind: 'refused', line: '{"call":"a.b","input":{"undeclared":true}}' },
        ])}a.c unknown to the port\n`;

        // Then - the compared call and its two lines alone, and a compact text keeps a string's spaces
        expect([...comparedOf(text)]).toStrictEqual([
            [
                'a.b',
                [
                    { kind: 'recorded', line: '{"call":"a.b","input":{}}' },
                    { kind: 'refused', line: '{"call":"a.b","input":{"undeclared":true}}' },
                ],
            ],
        ]);
        expect(compact(`{ "a b" : [ 1, "c ${quote} d" ] }\n`)).toBe(`{"a b":[1,"c ${quote} d"]}`);
    });
});
