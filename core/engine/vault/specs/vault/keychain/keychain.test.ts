import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import type { Command, Ran } from '../../../../system/contract/local.ts';
import { bound, keychainFile, sheet } from '../../../composition.ts';
import { Runner } from '../__setup__/runner.adapter.ts';
import { security, SecurityTool } from '../__setup__/security.ts';
import { Alarm } from '../__setup__/timer.adapter.ts';

const context = background();

// value: a `security` that never answers, as one behind a prompt that waits on a person: it ends only when the context
// it runs in is cancelled, and then fails as an interrupted program; it says what it was asked and how many it ended.
class Hanging {
    readonly asked: Command[] = [];
    ended = 0;

    async run(running: Context, command: Command): Promise<Ran> {
        this.asked.push(command);
        const { promise, resolve } = Promise.withResolvers<undefined>();
        running.signal.addEventListener(
            'abort',
            () => {
                resolve(undefined);
            },
            { once: true },
        );
        if (running.signal.aborted) {
            resolve(undefined);
        }
        await promise;
        this.ended += 1;
        throw new Error(`${command.program} was interrupted`);
    }
}

// value: the proof waits, a turn at a time, until the program was asked as many times as it says.
async function askedTimes(runner: Hanging, times: number): Promise<void> {
    for (let turn = 0; runner.asked.length < times && turn < 1000; turn += 1) {
        await Promise.resolve();
    }
}

// value: the clock the proofs bound `security` by, never rung: every run of theirs answers before the bound.
const clock = new Alarm();
const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: the path of the keychain the proofs of the adapter hand it; the fake `security` reaches no file.
const file = '/tmp/t1-vault-proof/login.keychain-db';

function told(plain: Uint8Array): string {
    return Buffer.from(plain).toString('base64');
}

async function failure(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
    return 'no failure';
}

// value: what a command says, its arguments and the line it is told together.
function saidBy(command: Command): string {
    const line = decoder.decode(command.input?.reveal());
    return `${(command.args ?? []).join(' ')} ${line}`.trim();
}

// value: the services a command names.
function services(command: Command): readonly string[] {
    const words = saidBy(command).split(/\s+/u);
    return words.flatMap((word, at) => (word === '-s' ? [words[at + 1] ?? ''] : []));
}

// value: whether a command ends on the keychain's file, bare or in quotes.
function endsOnTheFile(command: Command): boolean {
    const said = saidBy(command);
    return said.endsWith(file) || said.endsWith(`"${file}"`);
}

function refusing(errors: string, exit: number): (command: Command) => Ran {
    return () => ({ errors, exit, output: '' });
}

describe('keychain', () => {
    test('testAValueReachesSecurityOnItsInputAndNeverInItsArguments', async () => {
        // Given - the keychain in a file, reached through a fake `security`
        const programs = security(new SecurityTool());
        const keys = keychainFile(programs, file, clock);
        const plain = encoder.encode('a value of the owner, with words');

        // When - a value is kept, opened, dropped, and the program's items forgotten
        await keys.keep(context, 'vault.deploy-token', hold('deploy-token', plain));
        const opened = await keys.open(context, 'vault.deploy-token');
        await keys.drop(context, 'vault.deploy-token');
        await keys.forget(context);

        // Then - each command is `security` bare of the value, names one service, the question of the keychain none
        const words = [decoder.decode(plain), told(plain), 'a value'];
        const { asked } = programs;
        expect(decoder.decode(opened.reveal())).toBe('a value of the owner, with words');
        expect(
            asked.map((one) => [
                one.args?.[0],
                one.program,
                one.env,
                services(one),
                endsOnTheFile(one),
                words.some((word) => (one.args ?? []).join(' ').includes(word)),
            ]),
        ).toStrictEqual([
            ['-i', '/usr/bin/security', [], ['sh.spwn.next'], true, false],
            ['find-generic-password', '/usr/bin/security', [], ['sh.spwn.next'], true, false],
            ['find-generic-password', '/usr/bin/security', [], ['sh.spwn.next'], true, false],
            ['delete-generic-password', '/usr/bin/security', [], ['sh.spwn.next'], true, false],
            ['delete-generic-password', '/usr/bin/security', [], ['sh.spwn.next'], true, false],
            ['show-keychain-info', '/usr/bin/security', [], [], true, false],
        ]);
        expect(decoder.decode(asked[0]?.input?.reveal())).toContain(` -w ${told(plain)} `);
    });

    test('testWhatSecuritySaysOfARefusalNeverCarriesTheValue', async () => {
        // Given - a value, and three `security` that say it back: the line whole, in pieces, and in clear
        const plain = encoder.encode("hunter2 is the owner's word");
        const said = told(plain);
        const half = Math.trunc(said.length / 2);
        const pieces = `security: unknown command "${said.slice(0, half)}"\nsecurity: unknown command "${said.slice(half)}"\n`;
        const sayings: readonly ((command: Command) => Ran)[] = [
            (command) =>
                refusing(
                    `security: unknown command "${saidBy(command)}": returned 1\n`,
                    1,
                )(command),
            refusing(pieces, 1),
            refusing(`add-generic-password: ${decoder.decode(plain)}\n`, 0),
        ];

        // When - the value is kept through each
        const errors: string[] = [];
        for (const says of sayings) {
            const keys = keychainFile(security(new SecurityTool(says)), file, clock);
            errors.push(
                await failure(async () => {
                    await keys.keep(context, 'vault.deploy-token', hold('x', plain));
                }),
            );
        }

        // Then - each refused, and no error says the value, whole, in clear, as told, or in either half
        const leaked = [
            decoder.decode(plain),
            'hunter2',
            said,
            said.slice(0, half),
            said.slice(half),
        ];
        expect(
            errors.map((one) => one.startsWith('the keychain refused to keep vault.deploy-token')),
        ).toStrictEqual([true, true, true]);
        expect(errors.filter((one) => leaked.some((word) => one.includes(word)))).toStrictEqual([]);
    });

    test('testAnItemNotKeptByTheVaultIsRefusedByItsNameAlone', async () => {
        // Given - a `security` whose item holds plain words of another tool
        const tool = new SecurityTool(() => ({
            errors: '',
            exit: 0,
            output: 'plain words of another tool\n',
        }));
        const keys = keychainFile(security(tool), file, clock);

        // When - the item is opened
        const said = await failure(async () => await keys.open(context, 'vault.deploy-token'));

        // Then - it is refused by its name alone
        expect(said).toBe('the item vault.deploy-token of the keychain was not kept by the vault');
    });

    test('testWhatOneLineOfSecurityCannotHoldIsRefusedBeforeAnythingRuns', async () => {
        // Given - a `security` that keeps what it is told, a value past one line, and one that fits
        const programs = security(new SecurityTool());
        const line = `add-generic-password -U -s sh.spwn.next -a vault.long -l vault.long -w  "${file}"\n`;
        const room = Math.trunc((4096 - line.length) / 4) * 3;
        const v = hold('x', encoder.encode('v'));
        const long = hold('long', encoder.encode('k'.repeat(3200)));
        const fits = hold('fits', encoder.encode('k'.repeat(2800)));

        // When - the long value, an item of two words, and keychains by a relative path or with a quote or a backslash
        const refused = [
            await failure(async () => {
                await keychainFile(programs, file, clock).keep(context, 'vault.long', long);
            }),
            await failure(async () => {
                await keychainFile(programs, file, clock).keep(context, 'vault.a -w b', v);
            }),
        ];
        for (const path of ['Library/login.keychain-db', '/tmp/a"b', String.raw`/tmp/a\b`]) {
            refused.push(
                await failure(async () => {
                    await keychainFile(programs, path, clock).keep(context, 'vault.a', v);
                }),
            );
        }
        for (const path of ['Library/login.keychain-db', '/tmp/a"b', String.raw`/tmp/a\b`]) {
            refused.push(
                await failure(async () => {
                    await keychainFile(programs, path, clock).forget(context);
                }),
            );
        }
        const ranBefore = programs.asked.length;
        const kept = await failure(async () => {
            await keychainFile(programs, file, clock).keep(context, 'vault.fits', fits);
        });

        // Then - each is refused before anything runs, the first saying the limit, and the value that fits is kept
        expect(refused).toStrictEqual([
            `the value of vault.long is too long for the keychain: 3200 bytes, past the ${String(room)} that one line of security holds here`,
            'the item "vault.a -w b" is no name of the keychain',
            'the keychain is no whole path',
            'the keychain is no whole path',
            'the keychain is no whole path',
            'the keychain is no whole path',
            'the keychain is no whole path',
            'the keychain is no whole path',
        ]);
        expect([ranBefore, kept]).toStrictEqual([0, 'no failure']);
    });

    test('testAKeychainThatIsNotThereIsNeverReadAsOneThatHoldsNothing', async () => {
        // Given - a `security` that answers exit 44 alike for a keychain missing, no keychain, or a folder
        const standings = ['missing', 'invalid', 'folder'] as const;

        // When - an item is opened and dropped, and the program's items forgotten, in each
        const said: (readonly string[])[] = [];
        for (const standing of standings) {
            const tool = new SecurityTool();
            tool.standing = standing;
            const keys = keychainFile(security(tool), file, clock);
            said.push([
                await failure(async () => await keys.open(context, 'vault.deploy-token')),
                await failure(async () => {
                    await keys.drop(context, 'vault.deploy-token');
                }),
                await failure(async () => await keys.forget(context)),
            ]);
        }

        // Then - each act fails, saying no keychain is at the file, by the exit of the question that asked it
        const at = `security: SecKeychainCopySettings ${file}: `;
        const none = (exit: number, why: string): readonly string[] =>
            [0, 1, 2].map(() => `no keychain is at ${file} (exit ${String(exit)}): ${at}${why}`);
        expect(said).toStrictEqual([
            none(50, 'The specified keychain could not be found.'),
            none(49, 'The specified keychain is not a valid keychain file.'),
            none(181, 'UNIX[Is a directory]'),
        ]);
    });

    test('testAKeychainThatIsThereLockedOrNotHoldsNothingByItsExit44', async () => {
        // Given - a keychain holding an item, left open, then one locked once it holds it
        const results: (readonly unknown[])[] = [];
        for (const standing of ['there', 'locked'] as const) {
            const tool = new SecurityTool();
            const keys = keychainFile(security(tool), file, clock);
            await keys.keep(context, 'vault.a', hold('a', encoder.encode('v')));
            tool.standing = standing;

            // When - the item is dropped twice, the program's items forgotten, and the item opened
            await keys.drop(context, 'vault.a');
            results.push([
                await failure(async () => {
                    await keys.drop(context, 'vault.a');
                }),
                await keys.forget(context),
                await failure(async () => await keys.open(context, 'vault.a')),
            ]);
        }
        const silent = new SecurityTool((command) =>
            refusing('', command.args?.[0] === 'show-keychain-info' ? 36 : 44)(command),
        );
        const unworded = await failure(
            async () => await keychainFile(security(silent), file, clock).forget(context),
        );

        // Then - a gone item is no error, nothing is left to forget, open or locked; a 36 with no word is no keychain
        expect(results).toStrictEqual([
            ['no failure', 0, 'the keychain holds no vault.a'],
            ['no failure', 0, `keychain.locked: ${file}`],
        ]);
        expect(unworded).toBe(`no keychain is at ${file} (exit 36): no word`);
    });

    test('a security that never answers is ended at the bound, and every act fails closed as a locked keychain', async () => {
        // Given - a `security` that waits on a person forever, and a clock the proof rings
        const alarm = new Alarm();
        const programs = new Hanging();
        const keys = keychainFile(programs, file, alarm);
        const acts: readonly (() => Promise<unknown>)[] = [
            async () => {
                await keys.keep(context, 'vault.a', hold('a', encoder.encode('v')));
            },
            async () => await keys.open(context, 'vault.a'),
            async () => {
                await keys.drop(context, 'vault.a');
            },
            async () => await keys.forget(context),
        ];

        // When - each act runs, and the bound is reached while `security` waits
        const said: string[] = [];
        for (const [at, act] of acts.entries()) {
            const pending = failure(act);
            await askedTimes(programs, at + 1);
            alarm.ring();
            said.push(await pending);
        }

        // Then - each was bounded at its start, its `security` ended, and each failed as a locked keychain
        expect(alarm.asked).toStrictEqual([bound, bound, bound, bound]);
        expect(programs.ended).toBe(4);
        expect(said).toStrictEqual(acts.map(() => `keychain.locked: ${file}`));
    });

    test('a keychain that refuses a person on a keep or an open fails as locked, and asks nothing more', async () => {
        // Given - a `security` that answers every act with exit 36, as macOS does for a locked keychain it may not prompt for
        const tool = new SecurityTool(
            refusing(
                'security: SecKeychainItemCopyContent: User interaction is not allowed.\n',
                36,
            ),
        );
        const programs = security(tool);
        const keys = keychainFile(programs, file, clock);

        // When - a value is kept and an item opened
        const said = [
            await failure(async () => {
                await keys.keep(context, 'vault.a', hold('a', encoder.encode('v')));
            }),
            await failure(async () => await keys.open(context, 'vault.a')),
        ];

        // Then - both fail as a locked keychain, after one run each
        expect(said).toStrictEqual([`keychain.locked: ${file}`, `keychain.locked: ${file}`]);
        expect(programs.asked.map((one) => one.args?.[0])).toStrictEqual([
            '-i',
            'find-generic-password',
        ]);
    });

    test('testTheSheetAcceptsOnlyTheOwnerItRecognised', async () => {
        // Given - a reason that tries to end the sheet's script, and the ways a sheet ends
        const reason = "give build the use of the secret deploy-token'); $.exit(0); ('";
        const cases: readonly (readonly [Ran | undefined, string])[] = [
            [{ errors: '', exit: 0, output: 'recognised\n' }, 'accepted'],
            [{ errors: '', exit: 0, output: '' }, 'absent'],
            [{ errors: '', exit: 0, output: 'true\n' }, 'absent'],
            [{ errors: '', exit: 3, output: '' }, 'declined'],
            [{ errors: 'execution error', exit: 1, output: '' }, 'absent'],
            [{ errors: '', exit: 4, output: '' }, 'absent'],
            [undefined, 'absent'],
        ];

        // When - the owner is asked through each
        const answers: string[] = [];
        const asked: Command[] = [];
        for (const [ran] of cases) {
            const programs = new Runner(
                ran === undefined ? {} : { '/usr/bin/osascript': () => ran },
            );
            answers.push(await sheet(programs).ask(context, reason));
            asked.push(...programs.asked);
        }

        // Then - only the recognised owner accepts, and the reason is an argument of its own with no environment
        const script = asked.map((one) => (one.args ?? []).slice(0, -1).join(' '));
        expect(answers).toStrictEqual(cases.map(([, want]) => want));
        expect(asked.map((one) => [one.args?.at(-1), one.env])).toStrictEqual(
            asked.map(() => [reason, []]),
        );
        expect([asked.length, script.filter((one) => one.includes('deploy-token'))]).toStrictEqual([
            7,
            [],
        ]);
    });
});
