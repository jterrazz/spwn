import { background, newMachine, progressingOn } from '@spwn/core/engine/extensiontest';
import type { Lasting, Machine } from '@spwn/core/engine/extensiontest';
import { withCancel } from '@spwn/core/extension';
import type { Context } from '@spwn/core/extension';
import { accounts } from '@spwn/extensions/accounts';

import { bounded, ending } from '../../../contract/bounded.ts';
import { signIn } from '../../../internal/application/signins.ts';

const who = ['gh', 'api', 'user', '--jq', '.login'] as const;
const login = bounded(870, ['gh', 'auth', 'login', '--web']);
const page = 'https://github.com/login/device';
const secret = 'gho_PLANTEDSECRET';
const asked = `${secret}\n! First copy your one-time code: 1A2B-3C4D\n`;
const input = { attended: 'false', service: 'gh' } as const;

// value: a machine signed out of GitHub whose `gh` signs in as the program handed says; and the words a watcher of the
// act is told, each step by its name and what it shows as it is shown.
function signing(program: Lasting): {
    readonly context: Context;
    readonly dev: Machine;
    readonly told: unknown[];
} {
    const told: unknown[] = [];
    const context = progressingOn(background(), {
        measure: () => undefined,
        show: (shown) => {
            told.push(shown);
        },
        step: (name) => {
            told.push(name);
        },
    });
    const dev = newMachine('dev', accounts())
        .answer('', 4, ...who)
        .answer('', 0, ...ending('/held'))
        .lasts(program, ...login);
    return { context, dev, told };
}

async function aborted(signal: AbortSignal): Promise<void> {
    if (!signal.aborted) {
        const { promise, resolve } = Promise.withResolvers<undefined>();
        signal.addEventListener('abort', () => {
            resolve(undefined);
        });
        await promise;
    }
}

// value: a program that says what it is handed, waits as long as it is told, then until its machine ends it; and the
// moment it said all, and how long it had waited when it ended, in milliseconds.
function waiting(
    said: readonly string[],
    waits: readonly number[] = [],
): {
    readonly ended: () => number | undefined;
    readonly program: Lasting;
    readonly shown: Promise<undefined>;
} {
    const shows = Promise.withResolvers<undefined>();
    let ended: number | undefined;
    return {
        ended: () => ended,
        program: async (say, signal, pass) => {
            for (const one of ['start one /held\n', ...said]) {
                say(one);
            }
            shows.resolve(undefined);
            let waited = 0;
            for (const one of waits) {
                if (!signal.aborted) {
                    pass(one);
                    waited += one;
                }
            }
            await aborted(signal);
            ended = waited;
            throw new Error(`the program ended, after ${said.join('')}`);
        },
        shown: shows.promise,
    };
}

// value: the words a sign-in is refused with, its causes among them.
async function refusal(run: Promise<unknown>): Promise<string> {
    try {
        await run;
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('live', () => {
    test('the code is told while the program still waits, and the sign-in ends by itself once it is used', async () => {
        // Given - a program that prints its code in two pieces, then waits for a person
        const used = Promise.withResolvers<undefined>();
        const shows = Promise.withResolvers<undefined>();
        const { context, dev, told } = signing(async (say) => {
            say(asked.slice(0, -6));
            say(asked.slice(-6));
            shows.resolve(undefined);
            await used.promise;
            dev.answer('ada\n', 0, ...who);
            return { errors: `${asked}Logged in as ada`, exit: 0, output: secret };
        });

        // When - it is asked, and the person uses the code
        const over = signIn(context, dev, input);
        await shows.promise;
        const before = [...told];
        used.resolve(undefined);

        // Then - the code came before the end, and the answer is the provider's own word, with nothing it printed
        expect(before).toStrictEqual([
            'ask GitHub for a sign-in',
            'sign in at GitHub',
            { address: page, code: '1A2B-3C4D' },
        ]);
        await expect(over).resolves.toStrictEqual({
            label: 'GitHub',
            machine: 'dev',
            provider: 'gh',
            who: 'ada',
        });
        expect(told.slice(3)).toStrictEqual(['read who is signed in']);
    });

    test('what a program says is told whole and once, wherever it is cut', async () => {
        // Given - a program for every place its words can be cut in two, the page of its entry among them
        const said = `${asked}Open this URL to continue: ${page}\n`;
        const cuts = Array.from(said, (_, at) =>
            signing(async (say) => {
                say(said.slice(0, at));
                say(said.slice(at));
                return await Promise.resolve({ exit: 1, output: said });
            }),
        );

        // When - each is asked, and ends badly
        const ends = await Promise.all(
            cuts.map(async ({ context, dev }) => await refusal(signIn(context, dev, input))),
        );

        // Then - none was taken for a page elsewhere, and each told the one code
        expect(new Set(ends)).toStrictEqual(
            new Set(['accounts.sign-in-failed: dev: `gh auth login --web` answered exit 1']),
        );
        expect(cuts.map(({ told }) => told.slice(2))).toStrictEqual(
            cuts.map(() => [{ address: page, code: '1A2B-3C4D' }]),
        );
    });

    test('a program its machine ended is a code nobody used, or one that asked nothing', async () => {
        // Given - a program that shows its code and one that shows none, both ended by the machine
        const late = [asked, ''].map((words) =>
            signing(async (say) => {
                say(words);
                return await Promise.resolve({ exit: 124, output: words });
            }),
        );

        // Then - each says so
        await expect(
            Promise.all(
                late.map(async ({ context, dev }) => await refusal(signIn(context, dev, input))),
            ),
        ).resolves.toStrictEqual([
            'accounts.code-expired: gh',
            'accounts.machine-failed: dev: `gh auth login --web` asked nothing of a person in a minute',
        ]);
    });

    test('a program that ended well proves nothing until the provider says who is signed in', async () => {
        // Given - a program that exits 0, and a provider that then exits 0 with no words
        const { context, dev } = signing(async () => {
            dev.answer('', 0, ...who);
            return await Promise.resolve({ exit: 0, output: secret });
        });

        // Then - it is a failure that says the command, and no word it printed
        await expect(refusal(signIn(context, dev, input))).resolves.toBe(
            'accounts.machine-failed: dev: the sign-in ended, and `gh api user --jq .login` does not say who is signed in',
        );
    });

    test('a code nobody used is over when its entry says, and its program is ended', async () => {
        // Given - a program that waits for ever, and nobody for the 870 seconds its entry gives a person
        const { ended, program } = waiting([asked], [869_999, 1, 1]);
        const { context, dev } = signing(program);

        // Then - the sign-in expired, said with no word of the program
        await expect(refusal(signIn(context, dev, input))).resolves.toBe(
            'accounts.code-expired: gh',
        );
        expect(ended()).toBe(870_000);
    });

    test('a program whose words are not known is ended after a minute, and said as such', async () => {
        // Given - a program that says a secret and no code
        const { ended, program } = waiting([secret, '\n'], [59_999, 1, 1]);
        const { context, dev, told } = signing(program);

        // Then - it says that its words are not known, with none of them, and nothing was shown
        await expect(refusal(signIn(context, dev, input))).resolves.toBe(
            'accounts.words-unknown: dev: `gh auth login --web`',
        );
        expect([ended(), told]).toStrictEqual([60_000, ['ask GitHub for a sign-in']]);
    });

    test('a program that names its page and no code that is known is not waited for a minute', async () => {
        // Given - words of a version to come
        const said = `Type 1A2B-3C4D there\nOpen this URL to continue: ${page}\n`;
        const { ended, program } = waiting([said], [4999, 1, 1]);
        const { context, dev, told } = signing(program);

        // Then - five seconds after the page it says so, and neither the page nor the code was told
        await expect(refusal(signIn(context, dev, input))).resolves.toBe(
            'accounts.words-unknown: dev: `gh auth login --web`',
        );
        expect([ended(), told]).toStrictEqual([5000, ['ask GitHub for a sign-in']]);
    });

    test('a code copied to the clipboard of the machine is shown', async () => {
        // Given - what gh prints on a machine that has a clipboard
        const copied = '! One-time code (1A2B-3C4D) copied to clipboard\n';
        const { context, dev, told } = signing(async (say) => {
            say(`${copied}Open this URL to continue in your web browser: ${page}\n`);
            dev.answer('ada\n', 0, ...who);
            return await Promise.resolve({ exit: 0, output: '' });
        });

        // Then - the person is told the code
        await expect(signIn(context, dev, input)).resolves.toMatchObject({ who: 'ada' });
        expect(told).toContainEqual({ address: page, code: '1A2B-3C4D' });
    });

    test('a program that can keep its code out of the clipboard is asked to', async () => {
        // Given - a gh whose help names the flag, and one whose help does not
        const flagged = bounded(870, ['gh', 'auth', 'login', '--web', '--clipboard=false']);
        const says = async (help: string): Promise<readonly string[]> => {
            const { context, dev } = signing(
                async () => await Promise.resolve({ exit: 1, output: '' }),
            );
            dev.answer(help, 0, 'gh', 'auth', 'login', '--web', '--help').answer('', 2, ...flagged);
            return [await refusal(signIn(context, dev, input))];
        };

        // Then - the first is given it, the second runs as before
        await expect(
            says('  -c, --clipboard   Copy one-time OAuth device code\n'),
        ).resolves.toStrictEqual([
            'accounts.sign-in-failed: dev: `gh auth login --web` answered exit 2',
        ]);
        await expect(says('  -w, --web   Open a browser\n')).resolves.toStrictEqual([
            'accounts.sign-in-failed: dev: `gh auth login --web` answered exit 1',
        ]);
    });

    test('a page its entry does not allow ends the program, and is never shown', async () => {
        // Given - a program that sends a person elsewhere
        const { ended, program } = waiting(['Open https://evil.example/login/device\n', asked]);
        const { context, dev, told } = signing(program);

        // Then - it is refused, and neither that page nor the code after it was told
        await expect(refusal(signIn(context, dev, input))).resolves.toBe(
            'accounts.page-refused: gh',
        );
        expect([ended(), told]).toStrictEqual([0, ['ask GitHub for a sign-in']]);
    });

    test('a cancel ends the program in its machine', async () => {
        // Given - a program that waits, its code shown
        const { ended, program, shown } = waiting([asked]);
        const { context, dev } = signing(program);
        const [cancellable, cancel] = withCancel(context);

        // When - the act is cancelled
        const over = refusal(signIn(cancellable, dev, input));
        await shown;
        cancel();

        // Then - the program ended, and the act with it
        await expect(over).resolves.toBe('accounts.cancelled: gh on dev');
        expect(ended()).toBe(0);
    });

    test('a cancelled sign-in whose program ends by a failure of its own is called cancelled', async () => {
        // Given - a program that answers its cancel with an exit that is not zero, its code shown
        const shows = Promise.withResolvers<undefined>();
        const { context, dev } = signing(async (say, signal) => {
            say(asked);
            shows.resolve(undefined);
            await aborted(signal);
            return { exit: 1, output: '' };
        });
        const [cancellable, cancel] = withCancel(context);
        const over = refusal(signIn(cancellable, dev, input));
        await shows.promise;

        // When - the act is cancelled
        cancel();

        // Then - it is what the person did, never a sign-in that failed
        await expect(over).resolves.toBe('accounts.cancelled: gh on dev');
    });

    test('a cancelled sign-in that was used all the same answers who is signed in', async () => {
        // Given - a code shown, used as the act is cancelled
        const { program, shown } = waiting([asked]);
        const { context, dev } = signing(program);
        const [cancellable, cancel] = withCancel(context);
        const over = signIn(cancellable, dev, input);
        await shown;
        dev.answer('ada\n', 0, ...who);

        // When - it is cancelled
        cancel();

        // Then - the person is told the machine is signed in
        await expect(over).resolves.toMatchObject({ machine: 'dev', who: 'ada' });
    });

    test.each([
        { asks: true, said: [asked], when: 'a cancel' },
        { asks: false, said: ['Open https://evil.example/login/device\n'], when: 'a page refused' },
    ])('$when the machine does not confirm is never said to have ended', async ({ asks, said }) => {
        // Given - a machine whose program is still there once it is asked
        const { program, shown } = waiting(said);
        const { context, dev } = signing(program);
        dev.answer('', 1, ...ending('/held'));
        const [cancellable, cancel] = withCancel(context);

        // When - the sign-in is cut
        const over = refusal(signIn(cancellable, dev, input));
        await shown;
        if (asks) {
            cancel();
        }

        // Then - it says so
        await expect(over).resolves.toMatch(/^accounts\.not-ended: gh on dev/u);
    });

    test('a program that fails says its command and its exit alone', async () => {
        // Given - a program that prints a secret and exits 1
        const { context, dev } = signing(
            async () => await Promise.resolve({ errors: secret, exit: 1, output: secret }),
        );

        // Then - neither stream is in the refusal
        await expect(refusal(signIn(context, dev, input))).resolves.toBe(
            'accounts.sign-in-failed: dev: `gh auth login --web` answered exit 1',
        );
    });

    test('every entry shipped names the mark of a sign-in, and one without is refused', () => {
        // Given - the kind, the entries it ships, and one of them with its mark taken out or emptied
        const [kind] = accounts().kinds ?? [];
        const entry = {
            label: 'Lamp',
            name: 'lamp',
            'sign-in': ['lamp', 'login'],
            'sign-out': ['lamp', 'logout'],
            'signed-out': { exit: 1 },
            who: ['lamp', 'who'],
        };
        const refused = (one: object): boolean => kind?.accepts(JSON.stringify(one)) !== undefined;

        // Then - a mark that names nothing is as none, and either proof is enough
        expect(kind?.shipped.size).toBe(3);
        expect([
            refused(entry),
            refused({ ...entry, 'signed-in': { exit: 0 } }),
            refused({ ...entry, 'signed-in': { account: false, exit: 0, says: '' } }),
            refused({ ...entry, 'signed-in': { account: true, exit: 0 } }),
            refused({ ...entry, 'signed-in': { exit: 0, says: 'signed in' } }),
        ]).toStrictEqual([true, true, true, false, false]);
    });
});
