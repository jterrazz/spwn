import { background } from '../../../../../kernel/confirmation/context.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import type { Command, Ran } from '../../../../system/contract/local.ts';
import {
    authFailed,
    interactionNotAllowed,
    invalidOwnerEdit,
    Keys,
    noAccessForItem,
    noKeychain,
    unlike,
    unread,
} from '../../../__tests__/vault/keychain-door.adapter.ts';
import { keychainFile, sheet } from '../../../composition.ts';

const context = background();
const encoder = new TextEncoder();

// value: the programs of a Mac as a proof hands them to the sheet, each by its absolute path, and every command they
// were run with, in order. A program the proof did not lay is no program, and runs nothing.
class Runner {
    readonly asked: Command[] = [];
    readonly #programs: ReadonlyMap<string, (command: Command) => Ran>;

    constructor(programs: Readonly<Record<string, (command: Command) => Ran>>) {
        this.#programs = new Map(Object.entries(programs));
    }

    async run(_context: unknown, command: Command): Promise<Ran> {
        this.asked.push(command);
        const answers = this.#programs.get(command.program);
        if (answers === undefined) {
            throw new Error(`no program ${command.program}`);
        }
        return await Promise.resolve(answers(command));
    }
}

// value: the path of the keychain the proofs of the adapter hand it; the fake door reaches no file.
const file = '/tmp/t1-vault-proof/login.keychain-db';

async function failure(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
    return 'no failure';
}

describe('keychain', () => {
    test('testAValueReachesSecurityOnItsInputAndNeverInItsArguments', async () => {
        // Given - the keychain in a file, reached through the door's keychain acts
        const door = new Keys();
        const keys = keychainFile(door, file);
        const plain = Uint8Array.of(...encoder.encode('a value "of" the owner\n'), 0, 255);

        // When - a value is kept, opened, dropped, and the program's items forgotten
        await keys.keep(context, 'vault.deploy-token', hold('deploy-token', plain));
        const opened = await keys.open(context, 'vault.deploy-token');
        await keys.drop(context, 'vault.deploy-token');
        const forgotten = await keys.forget(context);

        // Then - each act names the file and the item, the value reaches the door as its bytes, and no program runs
        expect(door.asked).toStrictEqual([
            { act: 'read', item: 'vault.deploy-token', path: file },
            { act: 'keep', item: 'vault.deploy-token', path: file, value: plain },
            { act: 'read', item: 'vault.deploy-token', path: file },
            { act: 'delete', item: 'vault.deploy-token', path: file },
            { act: 'forget', path: file },
        ]);
        expect([opened.reveal(), forgotten]).toStrictEqual([plain, 0]);
    });

    test('testWhatSecuritySaysOfARefusalNeverCarriesTheValue', async () => {
        // Given - a value, and a door that refuses to keep it with a status of no name
        const plain = encoder.encode("hunter2 is the owner's word");
        const door = new Keys();
        door.refuses = { keep: -34 };

        // When - the value is kept
        const said = await failure(async () => {
            await keychainFile(door, file).keep(context, 'vault.deploy-token', hold('x', plain));
        });

        // Then - the refusal says the act, the item and the status, and nothing of the value
        expect(said).toBe('the keychain refused to keep vault.deploy-token (status -34)');
    });

    test('a keep over an item it may read overwrites the value it read before it keeps the new one', async () => {
        // Given - a door holding an item, which hands each value it reads in a buffer the proof keeps
        const door = new Keys();
        door.items.set('vault.a', encoder.encode('the value kept before'));
        const handed: Uint8Array[] = [];
        const reading = door.read.bind(door);
        door.read = async (path, item) => {
            const told = await reading(path, item);
            if ('value' in told) {
                handed.push(told.value);
            }
            return told;
        };

        // When - another value is kept over it
        await keychainFile(door, file).keep(context, 'vault.a', hold('a', encoder.encode('new')));

        // Then - the one value read is all zeros, and the new value is kept
        expect([
            handed.map((value) => value.every((byte) => byte === 0)),
            new TextDecoder().decode(door.items.get('vault.a')),
        ]).toStrictEqual([[true], 'new']);
    });

    test('testAnItemNotKeptByTheVaultIsRefusedByItsNameAlone', async () => {
        // Given - a door whose item holds no bytes, which the vault never keeps
        const door = new Keys();
        door.items.set('vault.deploy-token', new Uint8Array());

        // When - the item is opened
        const said = await failure(
            async () => await keychainFile(door, file).open(context, 'vault.deploy-token'),
        );

        // Then - it is refused by its name alone
        expect(said).toBe('the item vault.deploy-token of the keychain was not kept by the vault');
    });

    test('testWhatOneLineOfSecurityCannotHoldIsRefusedBeforeAnythingRuns', async () => {
        // Given - a door that keeps what it is handed, an item of two words, a blank value, and no whole path
        const door = new Keys();
        const v = hold('x', encoder.encode('v'));
        const long = Uint8Array.from({ length: 64 * 1024 }, (_, at) => (at * 89 + 7) % 256);

        // When - each is kept or forgotten, then a long value kept and opened
        const refused = [
            await failure(async () => {
                await keychainFile(door, file).keep(context, 'vault.a -w b', v);
            }),
            await failure(async () => {
                await keychainFile(door, file).keep(
                    context,
                    'vault.a',
                    hold('x', new Uint8Array()),
                );
            }),
            await failure(async () => {
                await keychainFile(door, 'Library/login.keychain-db').keep(context, 'vault.a', v);
            }),
            await failure(async () => await keychainFile(door, '/tmp/a\nb').forget(context)),
        ];
        const before = door.asked.length;
        await keychainFile(door, file).keep(context, 'vault.long', hold('long', long));
        const read = await keychainFile(door, file).open(context, 'vault.long');

        // Then - each is refused before the door is asked, and the long value is read whole
        expect(refused).toStrictEqual([
            'the item "vault.a -w b" is no name of the keychain',
            'the keychain keeps no blank value',
            'the keychain is no whole path',
            'the keychain is no whole path',
        ]);
        expect([before, read.reveal()]).toStrictEqual([0, long]);
    });

    test('testAKeychainThatIsNotThereIsNeverReadAsOneThatHoldsNothing', async () => {
        // Given - a door that answers errSecNoSuchKeychain to every act, as macOS does of a path no keychain stands at
        const door = new Keys();
        door.refuses = { delete: noKeychain, forget: noKeychain, read: noKeychain };
        const keys = keychainFile(door, file);

        // When - an item is opened and dropped, and the program's items forgotten
        const said = [
            await failure(async () => await keys.open(context, 'vault.deploy-token')),
            await failure(async () => {
                await keys.drop(context, 'vault.deploy-token');
            }),
            await failure(async () => await keys.forget(context)),
        ];

        // Then - each act fails, saying no keychain is at the file
        expect(said).toStrictEqual(
            said.map(() => `no keychain is at ${file} (status ${String(noKeychain)})`),
        );
    });

    test('testAKeychainThatIsThereLockedOrNotHoldsNothingByItsExit44', async () => {
        // Given - a keychain holding an item, which is dropped
        const door = new Keys();
        const keys = keychainFile(door, file);
        await keys.keep(context, 'vault.a', hold('a', encoder.encode('v')));
        await keys.drop(context, 'vault.a');

        // When - the item is dropped again, the program's items forgotten, and the item opened
        const said = [
            await failure(async () => {
                await keys.drop(context, 'vault.a');
            }),
            await keys.forget(context),
            await failure(async () => await keys.open(context, 'vault.a')),
        ];

        // Then - a gone item is no error, nothing is left to forget, and the item is held no more
        expect(said).toStrictEqual(['no failure', 0, 'the keychain holds no vault.a']);
    });

    test('a keychain that would ask a person fails closed as locked on every act, whichever status says so', async () => {
        // Given - a door that answers each act as macOS does of a locked keychain, its user interaction off or on
        const said: string[] = [];
        for (const status of [authFailed, interactionNotAllowed]) {
            const door = new Keys();
            door.refuses = { delete: status, forget: status, keep: status, read: status };
            const keys = keychainFile(door, file);

            // When - a value is kept, an item opened and dropped, and the items forgotten
            said.push(
                await failure(async () => {
                    await keys.keep(context, 'vault.a', hold('a', encoder.encode('v')));
                }),
                await failure(async () => await keys.open(context, 'vault.a')),
                await failure(async () => {
                    await keys.drop(context, 'vault.a');
                }),
                await failure(async () => await keys.forget(context)),
            );
        }

        // Then - every act fails as a locked keychain
        expect(said).toStrictEqual(said.map(() => `keychain.locked: ${file}`));
    });

    test('an item added is kept, taken or different as the door says, and its value read is overwritten once held', async () => {
        // Given - a door over which a value is added, added again, then unlike what is read back, and one that is locked
        const door = new Keys();
        const keys = keychainFile(door, file);
        const value = hold('a', encoder.encode('v'));
        const read = encoder.encode('v');

        // When - each is added, and the item opened
        const first = await keys.add(context, 'vault.a', value);
        const second = await keys.add(context, 'vault.a', value);
        door.refuses = { add: unlike };
        const third = await keys.add(context, 'vault.b', value);
        door.refuses = { add: unread };
        const fourth = await keys.add(context, 'vault.b', value);
        door.refuses = { add: authFailed };
        const refused = await failure(async () => await keys.add(context, 'vault.b', value));
        door.read = async () => await Promise.resolve({ value: read });
        const opened = await keys.open(context, 'vault.a');

        // Then - no answer hides another, the value opened is whole and the bytes read are zeros
        expect([first, second, third, fourth, refused]).toStrictEqual([
            'kept',
            'taken',
            'different',
            'unread',
            `keychain.locked: ${file}`,
        ]);
        expect([opened.reveal(), read]).toStrictEqual([encoder.encode('v'), new Uint8Array(1)]);
    });

    test('an item looked for is there or not by a status alone, and a refusal is never an absence', async () => {
        // Given - a door that holds an item, then refuses to say
        const door = new Keys();
        door.items.set('vault.a', encoder.encode('v'));
        const keys = keychainFile(door, file);

        // When - it is looked for, then one that is not there, then both ways a door refuses
        const found = [await keys.has?.(context, 'vault.a'), await keys.has?.(context, 'vault.b')];
        const refused: string[] = [];
        for (const status of [authFailed, noAccessForItem]) {
            door.refuses = { holds: status };
            refused.push(await failure(async () => await keys.has?.(context, 'vault.a')));
        }

        // Then - it was there, then not, then nothing was told, and the door was never asked for a value
        expect(found).toStrictEqual([true, false]);
        expect(refused).toStrictEqual([
            `keychain.locked: ${file}`,
            `keychain.untrusted: vault.a in ${file}`,
        ]);
        expect(door.asked.map((one) => one.act)).toStrictEqual([
            'holds',
            'holds',
            'holds',
            'holds',
        ]);
    });

    test('an item another build kept fails as untrusted on every act, never as locked, and a keep leaves it as it was', async () => {
        // Given - a door answering as the real one of an item another build kept: read and delete refused, keep let
        const door = new Keys();
        door.items.set('vault.a', encoder.encode('kept by another build'));
        door.refuses = {
            delete: invalidOwnerEdit,
            forget: invalidOwnerEdit,
            read: noAccessForItem,
        };
        const keys = keychainFile(door, file);

        // When - the item is kept, opened and dropped, and the items forgotten
        const said = [
            await failure(async () => {
                await keys.keep(context, 'vault.a', hold('a', encoder.encode('v')));
            }),
            await failure(async () => await keys.open(context, 'vault.a')),
            await failure(async () => {
                await keys.drop(context, 'vault.a');
            }),
            await failure(async () => await keys.forget(context)),
        ];

        // Then - each act fails as untrusted, naming the item and the file, and the door was never asked to keep
        expect(said).toStrictEqual([
            `keychain.untrusted: vault.a in ${file}`,
            `keychain.untrusted: vault.a in ${file}`,
            `keychain.untrusted: vault.a in ${file}`,
            `keychain.untrusted: sh.spwn.next in ${file}`,
        ]);
        expect([
            door.asked.map((one) => one.act),
            new TextDecoder().decode(door.items.get('vault.a')),
        ]).toStrictEqual([['read', 'read', 'delete', 'forget'], 'kept by another build']);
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
