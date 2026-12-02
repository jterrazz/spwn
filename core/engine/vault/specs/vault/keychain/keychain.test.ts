import { background } from '../../../../../kernel/confirmation/context.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import type { Command, Ran } from '../../../../system/contract/local.ts';
import { keychainFile, sheet } from '../../../composition.ts';
import { keychainContract } from '../__setup__/contract.ts';
import { fakeKeychain } from '../__setup__/ground.ts';
import { Runner } from '../__setup__/runner.adapter.ts';
import { security, SecurityTool } from '../__setup__/security.ts';

const context = background();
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

// value: the services a command names, the words of its arguments and of the line it is told together.
function services(command: Command): readonly string[] {
    const words = [...(command.args ?? []), ...decoder.decode(command.input?.reveal()).split(/\s+/u)];
    return words.flatMap((word, at) => (word === '-s' ? [words[at + 1] ?? ''] : []));
}

describe('keychain', () => {
    keychainContract(
        'testTheFakeKeychainKeepsAsTheContractSays',
        ['com.other', 'sh.spwn', 'sh.spwn.next.other'],
        fakeKeychain,
    );

    test('testAValueReachesSecurityOnItsInputAndNeverInItsArguments', async () => {
        // Given - the keychain in a file, reached through a fake `security`
        const programs = security(new SecurityTool());
        const keys = keychainFile(programs, file);
        const plain = encoder.encode('a value of the owner, with words');

        // When - a value is kept, opened, dropped, and the program's items forgotten
        await keys.keep(context, 'vault.deploy-token', hold('deploy-token', plain));
        const opened = decoder.decode((await keys.open(context, 'vault.deploy-token')).reveal());
        await keys.drop(context, 'vault.deploy-token');
        await keys.forget(context);

        // Then - no argument holds the value, each command is the system's `security` with an empty environment, names
        // the program's own service once, the one asking whether the keychain is there naming none, and ends on the
        // keychain's file; the value was told on the input
        const { asked } = programs;
        expect(opened).toBe('a value of the owner, with words');
        expect(asked.map((one) => one.args?.[0])).toStrictEqual([
            '-i',
            'find-generic-password',
            'find-generic-password',
            'delete-generic-password',
            'delete-generic-password',
            'show-keychain-info',
        ]);
        expect(
            asked.filter((one) =>
                [decoder.decode(plain), told(plain), 'a value'].some((word) =>
                    (one.args ?? []).join(' ').includes(word),
                ),
            ),
        ).toStrictEqual([]);
        expect(asked.map((one) => [one.program, one.env])).toStrictEqual(
            asked.map(() => ['/usr/bin/security', []]),
        );
        expect(asked.map(services)).toStrictEqual([
            ['sh.spwn.next'],
            ['sh.spwn.next'],
            ['sh.spwn.next'],
            ['sh.spwn.next'],
            ['sh.spwn.next'],
            [],
        ]);
        expect(
            asked.map((one) =>
                `${(one.args ?? []).join(' ')} ${decoder.decode(one.input?.reveal())}`.trim().replace(/"$/u, ''),
            ),
        ).toStrictEqual(asked.map((one) => expect.stringMatching(new RegExp(`${file}$`, 'u'))));
        expect(decoder.decode(asked[0]?.input?.reveal())).toContain(` -w ${told(plain)} `);
    });

    test('testWhatSecuritySaysOfARefusalNeverCarriesTheValue', async () => {
        // Given - a value, and three `security` that say it back on their errors: the line whole, the line in pieces,
        // and the value in clear
        const plain = encoder.encode("hunter2 is the owner's word");
        const said = told(plain);
        const half = Math.trunc(said.length / 2);
        const sayings: readonly ((command: Command) => Ran)[] = [
            (command) => ({
                errors: `security: unknown command "${decoder.decode(command.input?.reveal())}": returned 1\n`,
                exit: 1,
                output: '',
            }),
            () => ({
                errors: `security: unknown command "${said.slice(0, half)}"\nsecurity: unknown command "${said.slice(half)}"\n`,
                exit: 1,
                output: '',
            }),
            () => ({ errors: `add-generic-password: ${decoder.decode(plain)}\n`, exit: 0, output: '' }),
        ];

        // When - the value is kept through each
        const errors: string[] = [];
        for (const says of sayings) {
            const keys = keychainFile(security(new SecurityTool(says)), file);
            errors.push(await failure(async () => await keys.keep(context, 'vault.deploy-token', hold('x', plain))));
        }

        // Then - each refused, and no error says the value, whole, in clear, as told, or in either half
        const leaked = [decoder.decode(plain), 'hunter2', said, said.slice(0, half), said.slice(half)];
        expect(errors.every((one) => one.startsWith('the keychain refused to keep vault.deploy-token'))).toBe(true);
        expect(errors.filter((one) => leaked.some((word) => one.includes(word)))).toStrictEqual([]);
    });

    test('testAnItemNotKeptByTheVaultIsRefusedByItsNameAlone', async () => {
        // Given - a `security` whose item holds plain words of another tool
        const keys = keychainFile(
            security(new SecurityTool(() => ({ errors: '', exit: 0, output: 'plain words of another tool\n' }))),
            file,
        );

        // When - the item is opened
        const said = await failure(async () => await keys.open(context, 'vault.deploy-token'));

        // Then - it is refused by its name alone
        expect(said).toBe('the item vault.deploy-token of the keychain was not kept by the vault');
    });

    test('testWhatOneLineOfSecurityCannotHoldIsRefusedBeforeAnythingRuns', async () => {
        // Given - a `security` that keeps what it is told
        const programs = security(new SecurityTool());
        const line = `add-generic-password -U -s sh.spwn.next -a vault.long -l vault.long -w  "${file}"\n`;
        const room = Math.trunc((4096 - line.length) / 4) * 3;
        const v = hold('x', encoder.encode('v'));

        // When - a value past one line, an item of two words, a keychain by a relative path and keychains whose path
        // holds a quote or a backslash are kept, then a value that fits
        const refused = [
            await failure(
                async () =>
                    await keychainFile(programs, file).keep(
                        context,
                        'vault.long',
                        hold('long', encoder.encode('k'.repeat(3200))),
                    ),
            ),
            await failure(async () => await keychainFile(programs, file).keep(context, 'vault.a -w b', v)),
            await failure(
                async () => await keychainFile(programs, 'Library/login.keychain-db').keep(context, 'vault.a', v),
            ),
            await failure(async () => await keychainFile(programs, '/tmp/a"b').keep(context, 'vault.a', v)),
            await failure(async () => await keychainFile(programs, String.raw`/tmp/a\b`).keep(context, 'vault.a', v)),
        ];
        const ranBefore = programs.asked.length;
        const fits = await failure(
            async () =>
                await keychainFile(programs, file).keep(context, 'vault.fits', hold('fits', encoder.encode('k'.repeat(2800)))),
        );

        // Then - each is refused before anything runs, the first saying the limit, and the value that fits is kept
        expect(refused).toStrictEqual([
            `the value of vault.long is too long for the keychain: 3200 bytes, past the ${String(room)} that one line of security holds here`,
            'the item "vault.a -w b" is no name of the keychain',
            'the keychain is no whole path',
            'the keychain is no whole path',
            'the keychain is no whole path',
        ]);
        expect([ranBefore, fits]).toStrictEqual([0, 'no failure']);
    });

    test('testAKeychainThatIsNotThereIsNeverReadAsOneThatHoldsNothing', async () => {
        // Given - a `security` that tells a keychain that is not there by the exit 44 of an item it finds none of, as
        // the real one does, for a file missing, a file that is no keychain, and a folder
        const standings = ['missing', 'invalid', 'folder'] as const;

        // When - an item is opened and dropped, and the program's items forgotten, in each
        const said: (readonly string[])[] = [];
        for (const standing of standings) {
            const tool = new SecurityTool();
            tool.standing = standing;
            const keys = keychainFile(security(tool), file);
            said.push([
                await failure(async () => await keys.open(context, 'vault.deploy-token')),
                await failure(async () => await keys.drop(context, 'vault.deploy-token')),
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
        // Given - a keychain holding an item, left open, then one locked once it holds it, and a `security` whose
        // question is answered 36 with no word
        const results: (readonly unknown[])[] = [];
        for (const standing of ['there', 'locked'] as const) {
            const tool = new SecurityTool();
            const keys = keychainFile(security(tool), file);
            await keys.keep(context, 'vault.a', hold('a', encoder.encode('v')));
            tool.standing = standing;

            // When - the item is dropped twice and the program's items forgotten
            await keys.drop(context, 'vault.a');
            results.push([
                await failure(async () => await keys.drop(context, 'vault.a')),
                await keys.forget(context),
                await failure(async () => await keys.open(context, 'vault.a')),
            ]);
        }
        const silent = keychainFile(
            security(
                new SecurityTool((command) =>
                    command.args?.[0] === 'show-keychain-info'
                        ? { errors: '', exit: 36, output: '' }
                        : { errors: '', exit: 44, output: '' },
                ),
            ),
            file,
        );
        const unworded = await failure(async () => await silent.forget(context));

        // Then - an item gone is no error and nothing is left to forget, locked or not, an item opened is none open and
        // refused locked; a 36 with no word is no keychain
        expect(results).toStrictEqual([
            ['no failure', 0, 'the keychain holds no vault.a'],
            ['no failure', 0, 'the keychain refused to open vault.a (exit 36): no word'],
        ]);
        expect(unworded).toBe(`no keychain is at ${file} (exit 36): no word`);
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
            const programs = new Runner(ran === undefined ? {} : { '/usr/bin/osascript': () => ran });
            answers.push(await sheet(programs).ask(context, reason));
            asked.push(...programs.asked);
        }

        // Then - only the sheet that recognised him accepts, and the reason is an argument of its own, never a word of
        // the script, with an empty environment
        expect(answers).toStrictEqual(cases.map(([, want]) => want));
        expect(
            asked.map((one) => [
                one.args?.at(-1),
                (one.args ?? []).slice(0, -1).join(' ').includes('deploy-token'),
                one.env,
            ]),
        ).toStrictEqual(asked.map(() => [reason, false, []]));
    });
});
