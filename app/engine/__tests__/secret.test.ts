import { loginOf, told } from '@spwn/core/engine/engine';
import type { Command, Ran } from '@spwn/core/engine/system/contract';
import type { Handler } from '@spwn/core/kernel/call/call';
import { Program } from '@spwn/core/kernel/command/command';
import { remote, serve as answer } from '@spwn/core/kernel/command/wire';
import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background } from '@spwn/core/kernel/confirmation/context';
import { held as heldFailure } from '@spwn/core/kernel/failure/failure';
import type { FailureError } from '@spwn/core/kernel/failure/failure';
import { from } from '@spwn/core/kernel/failure/mode';
import { inProcess } from '@spwn/core/kernel/record/process';
import { kept as screened } from '@spwn/core/kernel/secret/screen';
import { hold } from '@spwn/core/kernel/secret/value';
import type { Value } from '@spwn/core/kernel/secret/value';
import { compose as journalOf } from '@spwn/primitives/journal';

import { guarded, One } from '../serve.ts';
import { kept } from './__setup__/ground.ts';
import { act, inner, joined, leaked, securityOf, watch } from './__setup__/specimens.ts';

// value: the rounds the property runs, each with secrets of every family drawn anew, from the seed the run names.
const rounds = 64;
const seed = 2026;

const decoder = new TextDecoder();

// value: one secret: the family it was drawn from and its clear bytes, and the text those bytes read as.
type Drawn = { readonly family: string; readonly plain: Uint8Array; readonly text: string };

function drawn(family: string, plain: Uint8Array): Drawn {
    return { family, plain, text: decoder.decode(plain) };
}

// value: the Lehmer generator of Park and Miller, seeded, so a round draws the same secrets on every run and host.
function drawer(from: number): (below: number) => number {
    let state = from;
    return (below) => {
        state = (state * 48_271) % 2_147_483_647;
        return state % below;
    };
}

function pick(draw: (below: number) => number, letters: string, count: number): string {
    return Array.from({ length: count }, () => letters.charAt(draw(letters.length))).join('');
}

// value: a character of a time or a number, which a short secret made of these alone would meet in any log line.
const timeWords = '0123456789:TZ.-+';

const printable = Array.from({ length: 94 }, (_each, at) => String.fromCodePoint(0x21 + at)).join('');

// value: one secret of each family no shape of the screen names: bytes of any value, a short printable one, and words
// apart by spaces.
function unknown(draw: (below: number) => number): readonly Drawn[] {
    const raw = Uint8Array.from({ length: 12 + draw(37) }, () => draw(256));
    let short = pick(draw, printable, 4 + draw(4));
    while ([...short].every((letter) => timeWords.includes(letter))) {
        short = pick(draw, printable, 4 + draw(4));
    }
    const words = Array.from({ length: 2 + draw(3) }, () =>
        pick(draw, 'abcdefghijklmnopqrstuvwxyz', 3 + draw(5)),
    );
    const encoder = new TextEncoder();
    return [
        drawn('random bytes', raw),
        drawn('a short one', encoder.encode(short)),
        drawn('one with spaces', encoder.encode(words.join(' '))),
    ];
}

// invariant: a secret the property draws is one the screen leaves whole, alone and among words, so that what keeps it
// from crossing is that it is held as a `Value`, never that a shape of the screen matched it.
function screenedOut(plain: string): boolean {
    return (
        screened(plain) !== plain ||
        !screened(`the tool said ${plain} and stopped`).includes(plain)
    );
}

// value: a `security` that says back on its errors what it was told, as the real one does with a line it splits: the
// whole line, the value as it was told in two pieces, and the value in clear, each with an exit that refuses.
function tellers(key: Value): readonly ((command: Command) => Ran)[] {
    const plain = key.reveal() ?? new Uint8Array();
    const told = Buffer.from(plain).toString('base64');
    const half = Math.trunc(told.length / 2);
    return [
        (command) => ({
            errors: `security: unknown command "${decoder.decode(command.input?.reveal())}": returned 1\n`,
            exit: 1,
            output: '',
        }),
        () => ({
            errors: `security: unknown command "${told.slice(0, half)}"\nsecurity: unknown command "${told.slice(half)}"\n`,
            exit: 1,
            output: '',
        }),
        () => ({ errors: `add-generic-password: ${decoder.decode(plain)}\n`, exit: 2, output: '' }),
    ];
}

function words(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

// value: every place a call puts a secret it holds as a value: the subject of its failure, the words of its cause, a
// failure its cause holds, its answer, the documents of a watch and the failure it ends on, and a panic, whether it
// panics with the value or with its clear bytes. Every call but the watch is an act, so the journal keeps a line of it.
function holding(key: Value): readonly Handler[] {
    const noted = { key, note: 'signed in' };
    return [
        act('subject', async () => await Promise.reject(leaked.of(`signed with ${String(key)}`))),
        act(
            'cause',
            async () =>
                await Promise.reject(
                    leaked.because(
                        'the step',
                        new Error(
                            `the tool said ${String(key)}, ${key.toString()}, ${JSON.stringify(key)}, ${Bun.inspect(noted)} and ${JSON.stringify(noted)}`,
                        ),
                    ),
                ),
        ),
        act('held', async () => {
            const within = inner.because(String(key), new Error(Bun.inspect(noted)));
            return await Promise.reject(
                leaked.because(
                    'the step',
                    new Error(`asked twice: ${within.message}`, { cause: within }),
                ),
            );
        }),
        act('answer', async () => await Promise.resolve(noted)),
        watch('progress', async (_context, each) => {
            each(noted);
            await Promise.reject(leaked.of(Bun.inspect(noted)));
        }),
        act('panics', async () => await Promise.reject(noted)),
        act(
            'spills',
            async () =>
                await Promise.reject(`signed with ${decoder.decode(key.reveal())}`),
        ),
        act('keychain', async (): Promise<unknown> => {
            const refused: unknown[] = [];
            for (const says of tellers(key)) {
                const keys = loginOf(securityOf(says))('/keychains/login.keychain-db');
                refused.push(
                    await keys.keep(background(), 'vault.deploy-token', key).then(
                        () => undefined,
                        (error: unknown) => error,
                    ),
                );
            }
            return await Promise.reject(
                leaked.because(
                    'the keychain',
                    new Error(refused.filter((one) => one !== undefined).map(words).join('\n')),
                ),
            );
        }),
    ];
}

// value: every word a failure says, as a reader reads it: its sentence, its subject, the words of its cause, and the
// same of each failure its cause holds.
function said(error: unknown): string {
    if (error === undefined) {
        return '';
    }
    const all: string[] = [];
    for (let at: FailureError | undefined = from(error); at !== undefined;) {
        all.push(at.error(), at.subject, at.said());
        const cause = at.unwrap();
        at = cause === undefined ? undefined : heldFailure(cause);
    }
    return all.join(' | ');
}

// value: what every surface carried after each call that holds the secret was asked, through the engine as it serves:
// by name across a connection, then by its words as a face asks it, with the word given to each act.
async function surfaces(calls: readonly Handler[]): Promise<Readonly<Record<string, string>>> {
    const log = kept();
    let wire = '';
    const shelf = inProcess();
    const journal = journalOf(shelf, () => new Date('2026-11-30T09:00:00Z'));
    const notices: string[] = [];
    const handlers = guarded(new One(), background(), {
        calls,
        ended: (name, _took, error) => {
            const notice = told(name, 3_600_000, error);
            if (notice !== undefined) {
                notices.push(JSON.stringify(notice));
            }
        },
        keep: journal.keep,
        log,
        now: () => 0,
    });
    const across = handlers.map((handler) =>
        remote(handler.meta(), async () => {
            const [here, there] = joined();
            void answer(
                background(),
                {
                    read: there.read,
                    write: (bytes) => {
                        wire += decoder.decode(bytes);
                        there.write(bytes);
                    },
                },
                handlers,
            ).finally(() => {
                there.close();
            });
            return await Promise.resolve(here);
        }),
    );
    const failed: string[] = [];
    const answered: string[] = [];
    const documents: string[] = [];
    const faced: string[] = [];
    for (const one of across) {
        const out = await one
            .invoke(given(background()), '{}', (document) => {
                documents.push(Bun.inspect(document));
            })
            .then(
                (value: unknown) => [value, undefined] as const,
                (error: unknown) => [undefined, error] as const,
            );
        answered.push(Bun.inspect(out[0]));
        failed.push(said(out[1]));
        const asked = one.meta().name.split('.');
        const [, toldOut, refused] = await new Program({ calls: across, name: 'spwn' }).told(
            background(),
            one.meta().confirms ? [...asked, '--yes'] : asked,
        );
        faced.push(toldOut, refused);
    }
    const lines = (await shelf.all(background())).map(
        (row) => `${row.store} ${row.key} ${decoder.decode(row.document)}`,
    );
    if (lines.length === 0 || !log.lines().includes('specimen.subject refused: specimen.leaked')) {
        throw new Error(
            `the journal kept ${JSON.stringify(lines)} and the log ${JSON.stringify(log.lines())}, want a line of each act that ended and of each call refused`,
        );
    }
    if (!notices.some((notice) => notice.includes('specimen.subject failed: specimen.leaked'))) {
        throw new Error(`the notices told ${JSON.stringify(notices)}, want one of each act that ended`);
    }
    return {
        "the engine's log": log.lines(),
        'the answer read back': answered.join(' | '),
        'the documents read back': documents.join(' | '),
        'the failure read back': failed.join(' | '),
        'the journal': lines.join('\n'),
        'the notices': notices.join('\n'),
        'the wire': wire,
        'what a face is handed': faced.join(' | '),
    };
}

// value: whether text holds the secret, in clear or as a JSON string writes it.
function holds(text: string, plain: string): boolean {
    return text.includes(plain) || text.includes(JSON.stringify(plain).slice(1, -1));
}

function carrying(carried: Readonly<Record<string, string>>, plain: string): readonly string[] {
    return Object.entries(carried)
        .filter(([, text]) => holds(text, plain))
        .map(([surface]) => surface)
        .toSorted();
}

// value: one secret as a shape of the screen writes it: the words it is written in, and the part that must never
// cross.
type Shaped = { readonly family: string; readonly plain: string; readonly words: string };

const alnum = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const hex = '0123456789abcdef';

function issuedBy(family: string, parts: readonly string[]): Shaped {
    const plain = parts.join('');
    return { family, plain, words: plain };
}

// value: one secret of each shape the kernel's screen names, its body drawn; every issuer prefix is built by join, so
// no file of the repository holds a string a push protection reads as a token.
function shapes(draw: (below: number) => number): readonly Shaped[] {
    const password = `${pick(draw, alnum, 10)}Q9x`;
    const key = ['OPENSSH', 'PRIVATE KEY-----'].join(' ');
    const body = pick(draw, alnum, 64);
    return [
        issuedBy('GitHub', ['g', 'hp_', pick(draw, alnum, 36)]),
        issuedBy('GitHub fine-grained', ['github', '_pat_', pick(draw, alnum, 40)]),
        issuedBy('Anthropic', ['sk-', 'ant-api03-', pick(draw, alnum, 40)]),
        issuedBy('an sk- key', ['s', 'k-', pick(draw, alnum, 24)]),
        issuedBy('Stripe', ['s', 'k_', 'live_', pick(draw, alnum, 24)]),
        issuedBy('npm', ['n', 'pm_', pick(draw, alnum, 36)]),
        issuedBy('GitLab', ['gl', 'pat-', pick(draw, alnum, 24)]),
        issuedBy('a container registry', ['d', 'ckr_pat_', pick(draw, alnum, 24)]),
        issuedBy('DigitalOcean', ['d', 'op_v1_', pick(draw, hex, 64)]),
        issuedBy('Google', ['AI', 'za', pick(draw, alnum, 35)]),
        issuedBy('Slack', ['xo', 'xb-', pick(draw, '0123456789', 12), '-', pick(draw, alnum, 24)]),
        issuedBy('a Slack app', ['xa', 'pp-', '1-', pick(draw, alnum, 24)]),
        issuedBy('AWS', ['AK', 'IA', pick(draw, upper, 16)]),
        issuedBy('a JWT', ['eyJ', [pick(draw, alnum, 20), pick(draw, alnum, 30), pick(draw, alnum, 20)].join('.')]),
        issuedBy('a mixed run', ['A', pick(draw, alnum, 29 + draw(30)), 'z7']),
        issuedBy('a uuid', [pick(draw, hex, 8), pick(draw, hex, 4), pick(draw, hex, 4), pick(draw, hex, 4), pick(draw, hex, 12)].map((part, at) => (at === 0 ? part : `-${part}`))),
        { family: 'a private key', plain: body, words: `-----BEGIN ${key}\n${body}\n-----END ${key}` },
        { family: "a URL's password", plain: password, words: `https://bot:${password}@git.example/o/r` },
        { family: 'an Authorization header', plain: password, words: `Authorization: Bearer ${password}` },
        { family: 'a query named for a token', plain: password, words: `GET /hook?id=4&access_token=${password} 401` },
    ];
}

// value: every way a failure carries a shape in clear: its subject, the words of its cause, a cause within its cause
// as JavaScript chains it, a failure held behind that, an error the call owes no declaration, the stack of its cause,
// and a slip of the code that names it; and a watch that says nothing of it but fails on it.
function clear(shape: string): readonly Handler[] {
    const stacked = new Error('the step broke');
    stacked.stack = `Error: ${shape}\n    at step (${shape}:1:1)`;
    return [
        act('subject', async () => await Promise.reject(leaked.of(`signed with ${shape}`))),
        act(
            'cause',
            async () =>
                await Promise.reject(
                    leaked.because('the step', new Error(`the tool said ${shape}`)),
                ),
        ),
        act(
            'chained',
            async () =>
                await Promise.reject(
                    leaked.because(
                        'the step',
                        new Error('the tool failed', {
                            cause: new Error(`deeper: ${shape}`, {
                                cause: inner.because(shape, new Error(shape, { cause: shape })),
                            }),
                        }),
                    ),
                ),
        ),
        act('undeclared', async () => await Promise.reject(new Error(`the tool said ${shape}`))),
        act('stacked', async () => await Promise.reject(leaked.because('the step', stacked))),
        act('slip', async () => await Promise.reject(new TypeError(`${shape} is not a function`))),
        watch('progress', async () => {
            await Promise.reject(leaked.because(shape, new Error(shape)));
        }),
    ];
}

describe('secret', () => {
    test('testNoSecretHeldAsAValueCrossesTheEngine', async () => {
        // Given - every round's secrets of every family no shape of the screen names, each held as a value by every
        // call, and one round more of every shape the screen names, held as a value too
        const draw = drawer(seed);
        const found: string[] = [];
        const families: Drawn[] = shapes(draw).map((one) =>
            drawn(one.family, new TextEncoder().encode(one.words)),
        );
        for (let round = 0; round < rounds; round += 1) {
            families.push(
                ...unknown(draw).filter((one) => !screenedOut(one.text)),
            );
        }
        for (const [round, one] of families.entries()) {
            const where = carrying(
                await surfaces(holding(hold('vault:deploy-token', one.plain))),
                one.text,
            );
            if (where.length === 0) {
                continue;
            }
            const control = await surfaces(holding(hold('vault:deploy-token', undefined)));
            if (!holds(Object.values(control).join('\n'), one.text)) {
                found.push(
                    `seed ${String(seed)}, draw ${String(round)}, ${one.family} ${JSON.stringify(one.text)}: carried by ${where.join(', ')}`,
                );
            }
        }

        // Then - no surface carries a byte of any secret
        expect(found).toStrictEqual([]);
    });

    test('a secret of any shape the screen names, in clear in a failure, its cause chain or a stack, crosses the engine on no surface', async () => {
        // Given - every shape the screen names, in clear in every way a failure carries words
        const found: string[] = [];
        for (const one of shapes(drawer(seed + 1))) {
            const where = carrying(await surfaces(clear(one.words)), one.plain);
            if (where.length > 0) {
                found.push(`${one.family}: carried by ${where.join(', ')}`);
            }
        }

        // Then - the screen withheld each one on every surface
        expect(found).toStrictEqual([]);
    });
});
