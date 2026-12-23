import { bind, bindWatch } from '../../call/call.ts';
import type { Handler } from '../../call/call.ts';
import { typed } from '../../confirmation/confirmation.ts';
import { background } from '../../confirmation/context.ts';
import { shownAs } from '../../confirmation/known.ts';
import { failed, held, refused } from '../../failure/failure.ts';
import type { FailureError } from '../../failure/failure.ts';
import { Mode } from '../../failure/mode.ts';
import { wire as documents } from '../../schema/schema.ts';
import { hold, marker } from '../../secret/value.ts';
import { carry, failureOf } from '../carried.ts';
import type { Dialled } from '../lines.ts';
import { remote } from '../wire.ts';
import { pipe, servedOn } from './__setup__/connection.ts';
import { demo, failure } from './__setup__/told.ts';

const leaked = new Mode({
    code: 'specimen.leaked',
    repair: 'ask it again',
    type: failed,
    when: 'the tool refused',
});

const inner = new Mode({
    code: 'specimen.inner',
    repair: 'fix the inner step',
    type: refused,
    when: 'the inner step refused',
});

// value: one secret as a test makes it: the words it is written in, and the part of them that must never cross.
type Shaped = { readonly family: string; readonly plain: string; readonly words: string };

type Draw = (below: number) => number;

const alnum = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

// value: the Lehmer generator of Park and Miller, seeded, so the secrets drawn are the same on every run and every
// host. The oracle draws from Go's PCG seeded (2026, 1130), whose stream this port does not reproduce: the draws
// differ, the families and the rounds are the oracle's.
function drawer(seed: number): Draw {
    let state = seed;
    return (below) => {
        state = (state * 48_271) % 2_147_483_647;
        return state % below;
    };
}

function drawn(draw: Draw, letters: string, length: number): string {
    return Array.from({ length }, () => letters.charAt(draw(letters.length))).join('');
}

function issued(family: string, parts: readonly string[]): Shaped {
    const plain = parts.join('');
    return { family, plain, words: plain };
}

// value: one secret of each family the screen withholds, its body drawn anew each round; every issuer prefix is built
// by join, so no file of the repository holds a string a push protection reads as a token.
function secrets(draw: Draw): readonly Shaped[] {
    const password = `${drawn(draw, alnum, 10)}Q9x`;
    const key = ['OPENSSH', 'PRIVATE KEY-----'].join(' ');
    const jwt = [drawn(draw, alnum, 20), drawn(draw, alnum, 30), drawn(draw, alnum, 20)];
    return [
        issued('GitHub', ['g', 'hp_', drawn(draw, alnum, 36)]),
        issued('GitHub fine-grained', ['github', '_pat_', drawn(draw, alnum, 40)]),
        issued('Anthropic', ['sk-', 'ant-api03-', drawn(draw, alnum, 40)]),
        issued('Slack', ['xo', 'xb-', drawn(draw, '0123456789', 12), '-', drawn(draw, alnum, 24)]),
        issued('AWS', ['AK', 'IA', drawn(draw, upper, 16)]),
        issued('a JWT', ['eyJ', jwt.join('.')]),
        issued('a mixed run', ['A', drawn(draw, alnum, 29 + draw(30)), 'z7']),
        issued('a private key', [
            `-----BEGIN ${key}\n`,
            drawn(draw, alnum, 64),
            `\n-----END ${key}`,
        ]),
        {
            family: "a URL's password",
            plain: password,
            words: `https://bot:${password}@git.example/o/r`,
        },
        {
            family: 'an Authorization header',
            plain: password,
            words: `Authorization: Bearer ${password}`,
        },
        {
            family: 'a query named for a token',
            plain: password,
            words: `GET /hook?id=4&access_token=${password} 401`,
        },
    ];
}

const asking = {
    answers: documents.any(),
    errors: [leaked],
    inputs: {},
    mark: 'reads',
    summary: 'Fail.',
} as const;

// value: every place a failure takes words from: its subject, the words of its cause, a declared failure its cause
// holds, and the failure a watch ends with after a document that holds the secret as a value; each call fails with
// the words it is made with.
function failing(words: string): readonly Handler[] {
    const kept = inner.because(words, new Error(words));
    return [
        bind({ ...asking, example: 'specimen subject', name: 'specimen.subject' }, async () => {
            throw leaked.of(`the step ${words}`);
        }),
        bind({ ...asking, example: 'specimen cause', name: 'specimen.cause' }, async () => {
            throw leaked.because('the step', new Error(`the tool said: ${words} and stopped`));
        }),
        bind({ ...asking, example: 'specimen held', name: 'specimen.held' }, async () => {
            const twice = new Error(`asked twice: ${kept.message}`, { cause: kept });
            throw leaked.because('the step', twice);
        }),
        bindWatch(
            { ...asking, example: 'specimen progress', name: 'specimen.progress' },
            async (_context, _input, each: (document: unknown) => void) => {
                const key = hold('vault:deploy-token', new TextEncoder().encode(words));
                each({ note: 'signed in', key });
                throw leaked.of(words);
            },
        ),
    ];
}

const decoder = new TextDecoder();

// value: the calls across a connection whose answering end is recorded byte for byte, each line as it is written.
function recorded(handlers: readonly Handler[], wire: string[]): readonly Handler[] {
    return handlers.map((handler) =>
        remote(handler.meta(), async () => {
            const [here, there] = pipe();
            const recording: Dialled = {
                close: there.close,
                read: there.read,
                write: (bytes) => {
                    wire.push(decoder.decode(bytes));
                    there.write(bytes);
                },
            };
            void servedOn(recording, handlers);
            return await Promise.resolve(here);
        }),
    );
}

// value: every word a failure says, as a reader on either side reads it: its whole sentence, its subject, the words of
// its cause, and the same of each failure its cause holds.
function said(error: FailureError | undefined): string {
    const words: string[] = [];
    for (let at = error; at !== undefined; at = held(at.unwrap())) {
        words.push(at.error(), at.subject, at.said());
    }
    return words.join(' | ');
}

function whole(error: FailureError | undefined): boolean {
    const mode = error?.mode;
    const kept =
        mode?.code === leaked.code && mode.type === leaked.type && mode.when === leaked.when;
    return kept && mode.repair === leaked.repair && error?.error().includes(marker) === true;
}

// value: what crossed for one secret and one call, each place it could cross named, and a word when the failure did
// not cross whole.
async function crossed(shaped: Shaped, at: number): Promise<readonly string[]> {
    const calls = failing(shaped.words);
    const wire: string[] = [];
    const handler = calls[at];
    const far = recorded(calls, wire)[at];
    if (handler === undefined || far === undefined) {
        return ['no call'];
    }
    const { name } = handler.meta();
    const each: string[] = [];
    const local = await failure(handler.invoke(background(), '', () => undefined));
    const remoteFailure = await failure(
        far.invoke(background(), '', (document) => {
            each.push(Bun.inspect(document));
        }),
    );
    const told = await demo(calls).told(background(), name.split('.'));
    const places = {
        'the documents of the watch': each.join(' '),
        'the failure here': said(local),
        'the failure over there': said(remoteFailure),
        'the wire': wire.join(''),
        'what a face is handed': told[2],
    };
    const carried = Object.entries(places)
        .filter(([, words]) => words.includes(shaped.plain))
        .map(([where]) => `${shaped.family}, ${name}: ${where} carries the secret`);
    const broken = [local, remoteFailure]
        .filter((error) => !whole(error))
        .map(() => `${shaped.family}, ${name}: the failure did not cross whole`);
    return [...carried, ...broken];
}

describe('carried', () => {
    test('testNoSecretShapeCrossesTheBoundaryOfAFailure', async () => {
        // Given - 40 rounds of one secret of each family, each in every place a failure takes words from
        const draw = drawer(2026);
        const shapes = Array.from({ length: 40 }, () => secrets(draw)).flat();
        const asked = shapes.flatMap((shaped) => [0, 1, 2, 3].map((at) => [shaped, at] as const));
        const found = await Promise.all(
            asked.map(async ([shaped, at]) => await crossed(shaped, at)),
        );

        // Then - no byte of a secret crosses, and every failure crosses whole with the secret withheld
        expect(found.flat()).toStrictEqual([]);
    }, 60_000);

    test('a slip of the platform that echoes what it was handed crosses as a break, with no words', async () => {
        // Given - a call that hands a secret, wrong-typed, to the platform, which echoes it in its error
        const plain = 'hunter2-the-plain-text';
        const slipping = bind(
            { ...asking, errors: [], example: 'specimen slip', name: 'specimen.slip' },
            async () => {
                const made: unknown = Reflect.apply(Buffer.alloc.bind(Buffer), undefined, [plain]);
                return await Promise.resolve({ made });
            },
        );
        const told = await demo(recorded([slipping], [])).told(background(), ['specimen', 'slip']);

        // Then - it is Spwn broken, naming the call alone, and the secret handed is nowhere
        expect(told).toStrictEqual([1, '', 'command.call-broke: specimen.slip']);
    });

    test('a refusal of a name of a megabyte crosses to another program echoing 4096 characters of it and an ellipsis', () => {
        // Given - a refusal of a name of a megabyte
        const name = 'm'.repeat(1024 * 1024);

        // When - it crosses to another program and is told there
        const carried = carry(inner.of(name));
        const told = failureOf(carried).error();

        // Then - the subject that crosses and the sentence told on the other side echo 4096 characters, then an ellipsis
        expect([carried.subject, told]).toStrictEqual([
            `${'m'.repeat(4096)}…`,
            `specimen.inner: ${'m'.repeat(4096)}…`,
        ]);
    });

    test('a call asked of a far program carries the name typed and the mark it answers', async () => {
        // Given - a call across a connection whose asking end is recorded as it is written
        const wire: string[] = [];
        const handlers = failing('a word');
        const [asks] = handlers;
        const call =
            asks &&
            remote(asks.meta(), async () => {
                const [here, there] = pipe();
                void servedOn(there, handlers);
                const write = (bytes: Uint8Array): void => {
                    wire.push(decoder.decode(bytes));
                    here.write(bytes);
                };
                return await Promise.resolve({ close: here.close, read: here.read, write });
            });

        // When - a person answers a question with a name, and another call is asked with nothing typed
        const word = typed(shownAs(background(), 'doubt:5e1f0c3a5e1f0c3a'), 'Build Box');
        await call?.invoke(word, '{}').catch(() => undefined);
        await call?.invoke(background(), '{}').catch(() => undefined);

        // Then - the first line holds both, the second neither
        const [first, second] = wire.map((line): unknown => JSON.parse(line));
        expect(first).toMatchObject({ seen: 'doubt:5e1f0c3a5e1f0c3a', typed: 'Build Box' });
        expect([second].filter((line) => JSON.stringify(line).includes('seen'))).toStrictEqual([]);
    });

    test('a refusal another program said keeps the name that program gave itself', () => {
        // Given - a refusal that crossed from a program of another name
        const heard = failureOf({
            code: 'specimen.heard',
            holds: undefined,
            repair: 'run `spwn doctor`',
            said: undefined,
            subject: undefined,
            type: refused,
            when: 'said by `spwn engine status`',
        });

        // Then - its words are those it was given
        expect([heard.repair, heard.mode.repair, heard.mode.when]).toStrictEqual([
            'run `spwn doctor`',
            'run `spwn doctor`',
            'said by `spwn engine status`',
        ]);
    });
});
