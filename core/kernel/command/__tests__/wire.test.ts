import { bind } from '../../call/call.ts';
import { given } from '../../confirmation/confirmation.ts';
import { background } from '../../confirmation/context.ts';
import { wire } from '../../schema/schema.ts';
import { lines } from '../lines.ts';
import { lost } from '../modes.ts';
import { remote } from '../wire.ts';
import { across, breaking, judged, pipe, servedOn } from './__setup__/connection.ts';
import {
    drink,
    empty,
    erase,
    greet,
    greeting,
    greetInputs,
    listeningWatch,
    machined,
    shred,
    status,
    tail,
    tidy,
} from './__setup__/specimens.ts';
import type { Greeting } from './__setup__/specimens.ts';
import { demo, failure, handed } from './__setup__/told.ts';

const broken = bind(
    {
        answers: greeting,
        errors: [],
        example: 'specimen break ada',
        inputs: greetInputs,
        mark: 'reads',
        name: 'specimen.break',
        summary: 'Break the well.',
    },
    async (_context, input): Promise<Greeting> =>
        await Promise.resolve({ text: input.name.repeat(-1), heard: null }),
);

const dropped: string[] = [];

// value: a call confirmed by the label of the job it drops, as an extension declares one, handed on a machine.
const drop = machined(
    bind(
        {
            confirm: (input) => ({ consequence: `the job ${input.label}` }),
            answers: wire.any(),
            errors: [],
            example: 'aimed drop sync --on dev --confirm sync',
            inputs: { label: { help: 'the job', how: 'argument' } },
            mark: 'confirm',
            name: 'aimed.drop',
            names: 'label',
            summary: 'Drop a job, once its label is typed again.',
        },
        async (_context, input) => {
            dropped.push(input.label);
            return await Promise.resolve({ machine: `dropped ${input.label}` });
        },
    ),
);

const listened = '{"each":{"text":"listening","heard":null}}';

const opened = String.raw`0 "{\"text\":\"open\",\"heard\":null}\n" "" []`;

const tidying = '"input":{"name":"letter","remove":"true"},"target":"dev"';

const faced = [
    [
        '{"call":"specimen.erase","input":{"name":"letter"},"typed":"letter"}',
        '{"answer":{"name":"letter"}}',
    ],
    [
        '{"call":"specimen.erase","input":{"name":"letter"},"typed":"parcel"}',
        '"code":"confirmation.mismatch"',
    ],
    [
        '{"call":"specimen.erase","input":{"name":"letter"},"confirmed":true}',
        '"code":"confirmation.name-needed"',
    ],
    [
        '{"call":"specimen.empty","input":{"name":"ada"},"typed":"ada"}',
        '"code":"confirmation.needed"',
    ],
    [
        `{"call":"specimen.tidy",${tidying},"typed":"dev"}`,
        '{"answer":{"name":"letter","remove":"true"}}',
    ],
    [`{"call":"specimen.tidy",${tidying},"typed":"letter"}`, '"code":"confirmation.mismatch"'],
    [`{"call":"specimen.tidy",${tidying},"confirmed":true}`, '"code":"confirmation.name-needed"'],
    [
        '{"call":"specimen.tidy","input":{"name":"letter"},"target":"dev","confirmed":true}',
        '{"answer":{"name":"letter","remove":""}}',
    ],
    [
        '{"call":"specimen.tidy","input":{"name":"letter","machine":"lab"},"target":"dev","confirmed":true}',
        '"code":"command.two-targets"',
    ],
] as const;

const targets = [
    [
        '{"call":"specimen.erase","target":"letter","typed":"letter"}',
        '{"answer":{"name":"letter"}}',
    ],
    [
        '{"call":"specimen.erase","target":"letter","typed":"parcel"}',
        '"code":"confirmation.mismatch"',
    ],
    ['{"call":"specimen.erase","target":"letter"}', '"code":"confirmation.name-needed"'],
    [
        '{"call":"specimen.erase","target":"letter","confirmed":true}',
        '"code":"confirmation.name-needed"',
    ],
    [
        '{"call":"specimen.erase","target":"letter","input":{"name":"parcel"},"typed":"letter"}',
        '"code":"command.two-targets"',
    ],
    [
        '{"call":"specimen.erase","target":"letter","input":{"name":"letter"},"typed":"letter"}',
        '"code":"command.two-targets"',
    ],
    ['{"call":"engine.status","target":"letter"}', '"code":"command.no-target"'],
    [
        '{"call":"specimen.empty","target":"ada","confirmed":true}',
        '{"answer":{"text":"emptied ada","heard":null}}',
    ],
    ['{"call":"specimen.empty","target":"ada"}', '"code":"confirmation.needed"'],
] as const;

const tidied = '"input":{"name":"letter","machine":"dev","Remove":"true"}';

// value: the lines of `word_test.go:17`; its lines 23 and 24 write `name` twice, which the port refuses at the decode
// as bad input (WIRE-ONE-KEY, `specs/port/divergences.md`), where the oracle answered a mismatch and the answer.
const matched = [
    [
        '{"call":"specimen.erase","target":"letter","named":true}',
        '"code":"confirmation.name-needed"',
    ],
    [
        '{"call":"specimen.erase","input":{"name":"letter"},"named":true,"confirmed":true}',
        '"code":"confirmation.name-needed"',
    ],
    [
        '{"call":"specimen.erase","target":"letter","named":true,"typed":"parcel"}',
        '"code":"confirmation.mismatch"',
    ],
    [
        '{"call":"specimen.erase","input":{"name":"parcel","Name":"letter"},"typed":"parcel"}',
        '"code":"call.bad-input"',
    ],
    [
        '{"call":"specimen.erase","input":{"name":"letter","Name":"letter"},"typed":"letter"}',
        '"code":"call.bad-input"',
    ],
    [
        '{"call":"specimen.erase","target":"parcel","input":{"Name":"letter"},"typed":"parcel"}',
        '"code":"command.two-targets"',
    ],
    [`{"call":"specimen.tidy",${tidied},"confirmed":true}`, '"code":"confirmation.name-needed"'],
    [
        `{"call":"specimen.tidy",${tidied},"typed":"dev"}`,
        '{"answer":{"name":"letter","remove":"true"}}',
    ],
    [`{"call":"specimen.tidy",${tidied},"typed":"lab"}`, '"code":"confirmation.mismatch"'],
] as const;

const sameAcross = [
    ['specimen', 'shred', 'letter', '--plan'],
    ['specimen', 'shred', 'letter', '--yes'],
    ['specimen', 'tail', '--follow'],
    ['specimen', 'greet', 'ada', '--voice', '!'],
    ['specimen', 'greet', 'ada', '--voice=!'],
    ['specimen', 'greet', 'ada', '-v', '!'],
    ['specimen', 'greet', ''],
    ['specimen', 'drink', 'ada'],
    ['specimen', 'empty', 'ada'],
    ['specimen', 'empty', 'ada', '--yes'],
    ['status'],
];

const typedAcross = [
    ['specimen', 'erase', 'letter', '--confirm', 'letter'],
    ['specimen', 'erase', 'letter', '--confirm', 'parcel'],
    ['specimen', 'erase', 'letter'],
    ['specimen', 'tidy', 'letter', '--on', 'dev', '--remove', '--confirm', 'dev'],
    ['specimen', 'tidy', 'letter', '--on', 'dev', '--remove', '--confirm', 'lab'],
    ['specimen', 'tidy', 'letter', '--on', 'dev', '--yes'],
];

describe('wire', () => {
    test('testACallAnswersTheSameAcrossTheSocket', async () => {
        // Given - the same calls answered here and across the socket, asked with the same words
        const handlers = [greet, drink, empty, status, shred, tail];
        const here = await Promise.all(
            sameAcross.map(async (args) => await handed(handlers, args)),
        );
        const remotes = across(handlers);
        const there = await Promise.all(
            sameAcross.map(async (args) => await handed(remotes, args)),
        );
        const drunk = await handed(handlers, ['specimen', 'drink', 'ada']);
        const alone = await handed(handlers, ['status']);

        // Then - each is handed word for word the same, the failure its cause holds included
        expect(there).toStrictEqual(here);
        expect(drunk).toBe(
            '1 "" "specimen.deep: ada: asked twice: specimen.nobody: rain" ["specimen.deep" "specimen.nobody"]',
        );
        expect(alone).toBe(opened);
    });

    test('testACallThatPanicsIsAnsweredAndTheEngineStaysUp', async () => {
        // Given - a call that breaks, across the socket, then a call that does not
        const handlers = across([broken, status]);
        const told = await demo(handlers).told(background(), ['specimen', 'break', 'ada']);
        const after = await handed(handlers, ['status']);

        // Then - the break is answered as one, naming the call alone, and the next call is answered as before
        expect(told).toStrictEqual([1, '', 'command.call-broke: specimen.break']);
        expect(after).toBe(opened);
    });

    test('testALostEngineIsSaid', async () => {
        // Given - an engine that reads one line and closes its end
        const gone = remote(greet.meta(), async () => {
            const [here, there] = pipe();
            void (async (): Promise<void> => {
                await there.read();
                there.close();
            })();
            return await Promise.resolve(here);
        });

        // Then - the call fails as a lost engine, never as an answer
        const failed = await failure(gone.invoke(background(), ''));
        expect(failed?.mode.code).toBe(lost.code);
    });

    test('testAWatchEndsWhenItsReaderGoes', async () => {
        // Given - a watch that answers once and listens until its context ends, served on one end of a connection
        const { ended, watch } = listeningWatch();
        const [here, there] = pipe();
        const served = servedOn(there, [watch]);
        here.write(new TextEncoder().encode('{"call":"specimen.listen"}\n'));
        const first = await lines(here).next();
        here.close();
        await served;

        // Then - the first document was read, and the watch ended when its reader went
        expect([first, ended()]).toStrictEqual([listened, true]);
    });

    test('a watch whose reader fails to read ends as one whose reader went', async () => {
        // Given - the same watch, served on a connection whose reads fail once the call is read
        const { ended, watch } = listeningWatch();
        const [here, there] = pipe();
        const served = servedOn(breaking(there), [watch]);
        here.write(new TextEncoder().encode('{"call":"specimen.listen"}\n'));
        const first = await lines(here).next();
        await served;

        // Then - the first document was read, and the failed read ended the watch
        expect([first, ended()]).toStrictEqual([listened, true]);
    });

    test('testTheEngineJudgesTheNameAFaceTyped', async () => {
        // Given - the lines a face sends for a named call, a call that asks a yes, and an erasing switch
        const told = await judged([erase, empty, machined(tidy)], faced);

        // Then - a name typed gives the word only when it is the name the call destroys
        expect(told).toStrictEqual(faced);
    });

    test('testATargetAndTheNameTypedAreHeldByTheEngine', async () => {
        // Given - lines that name what a call is made on as its target, with a name typed, a yes, or both
        const told = await judged([erase, empty, status], targets);

        // Then - the target is placed in the input, given once, and the name typed is held against it
        expect(told).toStrictEqual(targets);
    });

    test('testTheEngineAloneMatchesTheNameTyped', async () => {
        // Given - lines whose face says it matched, or whose input writes a key in another case, or twice
        const told = await judged([erase, machined(tidy)], matched);
        const asked = tidy.invoke(given(background()), '{"name":"letter","Remove":"true"}');
        const yes = await failure(asked);

        // Then - the name typed is matched by the engine alone, against the input the call reads
        expect(told).toStrictEqual(matched);
        expect(yes?.mode.code).toBe('confirmation.name-needed');
    });

    test('testANameTypedAnswersTheSameAcrossTheSocket', async () => {
        // Given - names typed at the command line, here and across the socket
        const handlers = [erase, machined(tidy)];
        const here = await Promise.all(
            typedAcross.map(async (args) => await handed(handlers, args)),
        );
        const remotes = across(handlers);
        const there = await Promise.all(
            typedAcross.map(async (args) => await handed(remotes, args)),
        );

        // Then - each answers the same on both sides
        expect(there).toStrictEqual(here);
    });

    test('a watch of a million documents is read with a heap that does not grow', async () => {
        // Given - an engine that answers a watch with a million documents, a thousand a chunk, then its answer
        const chunk = new TextEncoder().encode('{"each":{"seen":1}}\n'.repeat(1000));
        const end = new TextEncoder().encode('{"answer":{"seen":0}}\n');
        let sent = 0;
        const watch = remote(
            greet.meta(),
            async () =>
                await Promise.resolve({
                    close: () => undefined,
                    read: async () => {
                        sent += 1;
                        return await Promise.resolve(
                            sent <= 1000 ? chunk : sent === 1001 ? end : undefined,
                        );
                    },
                    write: () => undefined,
                }),
        );
        Bun.gc(true);
        const base = process.memoryUsage().heapUsed;
        let seen = 0;
        let peak = 0;
        await watch.invoke(background(), '', () => {
            seen += 1;
            if (seen % 250_000 === 0) {
                Bun.gc(true);
                peak = Math.max(peak, process.memoryUsage().heapUsed - base);
            }
        });

        // Then - each document was read, and the heap held no more than 32 MB above where it was
        expect(seen).toBe(1_000_000);
        expect(peak).toBeLessThan(32 * 1024 * 1024);
    }, 60_000);

    test('a face that breaks on a document is not told the engine was lost', async () => {
        // Given - a watch across the socket whose face throws on the first document it is handed
        const [listening] = across([tail]);
        let thrown: unknown;
        try {
            await listening?.invoke(background(), '{"follow":"true"}', () => {
                throw new TypeError('the face broke');
            });
        } catch (error) {
            thrown = error;
        }

        // Then - what the face threw is what the caller reads, never command.engine-lost
        expect(thrown instanceof TypeError ? thrown.message : thrown).toBe('the face broke');
    });

    test('a target given with a null input is placed in an input of its own', async () => {
        // Given - a target and the name typed, with an input written as null, where the oracle panics
        const line = '{"call":"specimen.erase","input":null,"target":"letter","typed":"letter"}';
        const told = await judged([erase], [[line, '{"answer":{"name":"letter"}}']]);

        // Then - the target is the input, and the name typed gives the word
        expect(told).toStrictEqual([[line, '{"answer":{"name":"letter"}}']]);
    });

    test('an input that writes one name twice in any case is refused before any name is matched', async () => {
        // Given - the line of the checkpoint's finding F1: the label written twice, the second typed
        const line =
            '{"call":"aimed.drop","input":{"machine":"dev","label":"keep","LABEL":"victim"},"typed":"victim"}';
        const told = await judged([drop], [[line, '"code":"call.bad-input"']]);

        // Then - it is bad input, and nothing is dropped
        expect(told).toStrictEqual([[line, '"code":"call.bad-input"']]);
        expect(dropped).toStrictEqual([]);
    });
});
