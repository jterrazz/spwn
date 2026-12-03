import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import { createSystem, realKernel } from '../../../../system/composition.ts';
import type { Keychain } from '../../../../vault/composition.ts';
import { loginOf } from '../../../composition.ts';
import { integration } from '../contract.specification.ts';

const security = '/usr/bin/security';

// value: what a chain of the contract hands the proof: a folder of its own and a run of a program of the VM.
type Chain = {
    readonly folder: (name: string) => string;
    readonly run: (argv: readonly string[]) => {
        readonly exitCode: number;
        readonly stderr: string;
        readonly stdout: string;
    };
};

// value: the items laid beside the program's own, each a service, an account and a label, which no act of the vault
// may reach: the Spwn before this one's, a neighbour named like the program's, and another app's whose account and
// label are a name of the program's items or its very service.
const lookalikes = [
    ['sh.spwn', 'vault.a', 'vault.a'],
    ['sh.spwn.next.other', 'vault.a', 'vault.a'],
    ['com.other.app', 'vault.a', 'vault.a'],
    ['com.other.app', 'sh.spwn.next', 'sh.spwn.next'],
] as const;

function bytes(text: string): Uint8Array {
    return new TextEncoder().encode(text);
}

// value: values of every byte the vault may be handed: words, a newline, quotes, a NUL, letters of any script, and a
// long run of bytes of every value.
function values(): readonly Uint8Array[] {
    return [
        bytes('with a space'),
        bytes('one\nline\nmore\n'),
        bytes('a "quote" and a \'quote\' and a \\'),
        Uint8Array.of(0, 1, 2, 0),
        bytes('clé ключ 鍵'),
        Uint8Array.from({ length: 1500 }, (_, at) => (at * 89 + 7) % 256),
    ];
}

// value: the keychain the engine opens in a file, reached through the keychain acts of the real door, which the system
// over the real kernel loads for a folder of state in a home of the chain's own, as the shipped engine has it.
async function opened(chain: Chain, path: string): Promise<Keychain> {
    const kernel = realKernel((code) => {
        throw new Error('the process was asked to end', { cause: code });
    });
    const home = realpathSync(chain.folder('home'));
    const told = await createSystem(kernel).opened(join(home, '.local/state/spwn-next'), home);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    return loginOf(told.local.keychain)(path);
}

// invariant: the keychain of a chain is a file of its folder, never `login.keychain-db`, which macOS unlocks with the
// account's password alone, made with a throwaway password, left unlocked until a proof locks it, never in the search
// list, and deleted when the chain ends; the items of the lookalikes are laid in it first.
function keychainOf(chain: Chain): string {
    const path = join(chain.folder('keys'), 'proof.keychain-db');
    const made = [
        chain.run([security, 'create-keychain', '-p', 'throwaway', path]),
        chain.run([security, 'set-keychain-settings', path]),
        ...lookalikes.map(([service, account, label]) =>
            chain.run([
                security,
                'add-generic-password',
                '-s',
                service,
                '-a',
                account,
                '-l',
                label,
                '-w',
                `kept by ${service} as ${label}`,
                path,
            ]),
        ),
    ];
    const failed = made.find((one) => one.exitCode !== 0);
    if (failed !== undefined) {
        throw new Error(`the keychain of the chain was not made: ${failed.stderr}`);
    }
    return path;
}

// value: what each lookalike holds, read by its service, account and label at once.
function lookalikesHold(chain: Chain, path: string): readonly string[] {
    return lookalikes.map(
        ([service, account, label]) =>
            chain.run([
                security,
                'find-generic-password',
                '-s',
                service,
                '-a',
                account,
                '-l',
                label,
                '-w',
                path,
            ]).stdout,
    );
}

function whole(): readonly string[] {
    return lookalikes.map(([service, , label]) => `kept by ${service} as ${label}\n`);
}

async function failure(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
    return 'no failure';
}

// value: the longest an act of a locked keychain may take: one that asks a person waits on a prompt for good.
const atOnce = 2000;

// value: what an act said, and whether it answered at once.
async function timed(act: () => Promise<unknown>): Promise<readonly [string, boolean]> {
    const start = performance.now();
    const said = await failure(act);
    return [said, performance.now() - start < atOnce];
}

// value: what a program of the chain wrote, and whether it ended at once.
function ranTimed(chain: Chain, argv: readonly string[]): readonly [string, boolean] {
    const start = performance.now();
    const done = chain.run(argv);
    return [done.stdout, performance.now() - start < atOnce];
}

async function readBack(keys: Keychain, item: string): Promise<string> {
    const value = await keys.open(background(), item);
    return Buffer.from(value.reveal() ?? new Uint8Array()).toString('base64');
}

// invariant: the keychain the engine opens on a Mac keeps as the vault's contract says on a real keychain of macOS:
// each value read whole, a value kept again replacing the one kept, an item dropped twice and then not opened, the
// program's items forgotten and counted, and no item of another service reached, whatever its account or its label.
// A locked keychain keeps and opens nothing, failing closed as `keychain.locked` with no prompt, and still lets the
// program's items go, as macOS deletes from one. The owner's login keychain, the Secure Enclave and Touch ID are never
// reached.
describe('login', () => {
    test('testTheLoginKeychainOfAHomeKeepsAsTheVaultsContractSays: each act as the contract says, and no lookalike reached', async () => {
        // Given - a keychain file of the chain beside the lookalikes' items, opened as the engine opens one
        const result = await integration.call(async ({ vm }) => {
            const path = keychainOf(vm);
            const context = background();
            try {
                const keys = await opened(vm, path);

                // When - each value is kept and opened, one kept again, dropped twice, then the rest forgotten twice
                const read: string[] = [];
                for (const [at, plain] of values().entries()) {
                    const item = `vault.value-${String(at)}`;
                    await keys.keep(context, item, hold(item, plain));
                    read.push(await readBack(keys, item));
                }
                await keys.keep(context, 'vault.a', hold('a', bytes('first')));
                await keys.keep(context, 'vault.a', hold('a', bytes('second')));
                const again = await readBack(keys, 'vault.a');
                await keys.drop(context, 'vault.a');
                await keys.drop(context, 'vault.a');
                const dropped = await failure(async () => await keys.open(context, 'vault.a'));
                const forgotten = [await keys.forget(context), await keys.forget(context)];
                return { again, dropped, forgotten, held: lookalikesHold(vm, path), read };
            } finally {
                vm.run([security, 'delete-keychain', path]);
            }
        });

        // Then - each value whole, the second kept, the dropped item gone, every item of the program forgotten once
        expect(result.value).toStrictEqual({
            again: Buffer.from('second').toString('base64'),
            dropped: 'the keychain holds no vault.a',
            forgotten: [values().length, 0],
            held: whole(),
            read: values().map((plain) => Buffer.from(plain).toString('base64')),
        });
    }, 60_000);

    test('a locked keychain keeps and opens nothing, failing closed as keychain.locked, and still lets the items go', async () => {
        // Given - a keychain file of the chain holding two items of the program beside the lookalikes', then locked
        const result = await integration.call(async ({ vm }) => {
            const path = keychainOf(vm);
            const context = background();
            try {
                const keys = await opened(vm, path);
                await keys.keep(context, 'vault.a', hold('a', bytes('mine')));
                await keys.keep(context, 'vault.b', hold('b', bytes('mine')));
                const locked = vm.run([security, 'lock-keychain', path]).exitCode;

                // When - while it is locked, a value is kept, one changed, one opened and dropped, the rest forgotten
                const refused = [
                    await timed(async () => {
                        await keys.keep(context, 'vault.c', hold('c', bytes('v')));
                    }),
                    await timed(async () => {
                        await keys.keep(context, 'vault.b', hold('b', bytes('changed')));
                    }),
                    await timed(async () => await keys.open(context, 'vault.a')),
                ];
                const dropped = await timed(async () => {
                    await keys.drop(context, 'vault.a');
                });
                let forgotten = -1;
                const forgetting = await timed(async () => {
                    forgotten = await keys.forget(context);
                });
                const unlocked = vm.run([security, 'unlock-keychain', '-p', 'throwaway', path]);
                const left = await failure(async () => await keys.open(context, 'vault.b'));
                return {
                    forgotten,
                    held: lookalikesHold(vm, path),
                    left,
                    letGo: [dropped, forgetting],
                    locked,
                    path,
                    refused,
                    unlocked: unlocked.exitCode,
                };
            } finally {
                vm.run([security, 'delete-keychain', path]);
            }
        });

        // Then - each refused as locked at once, both let go at once, one item forgotten, none left, every lookalike whole
        const said = `keychain.locked: ${result.value.path}`;
        expect(result.value).toStrictEqual({
            forgotten: 1,
            held: whole(),
            left: 'the keychain holds no vault.b',
            letGo: [
                ['no failure', true],
                ['no failure', true],
            ],
            locked: 0,
            path: result.value.path,
            refused: [
                [said, true],
                [said, true],
                [said, true],
            ],
            unlocked: 0,
        });
    }, 60_000);

    test('an item one build kept is refused to another build as keychain.untrusted, never as locked, at once, to open, keep or forget', async () => {
        // Given - an unlocked keychain file of the chain, and two builds of one program that keeps and opens an item
        const result = await integration.call(async ({ vm }) => {
            const path = keychainOf(vm);
            try {
                const home = realpathSync(vm.folder('home'));
                const builds = realpathSync(vm.folder('builds'));
                const keeper = fileURLToPath(new URL('__fixtures__/keeper.ts', import.meta.url));
                const built = [
                    ['a', '--compile'],
                    ['b', '--compile', '--minify'],
                ].map(([name = '', ...flags]) => {
                    const outfile = join(builds, name);
                    const made = vm.run([
                        process.execPath,
                        'build',
                        ...flags,
                        `--outfile=${outfile}`,
                        keeper,
                    ]);
                    return made.exitCode === 0 ? outfile : made.stderr;
                });
                const [a = '', b = ''] = built;
                const ran = (program: string, act: string): readonly [string, boolean] =>
                    ranTimed(vm, [program, act, home, path]);

                // When - build a keeps the item and opens it, then build b opens it, keeps another value over it and
                // forgets it, then a opens it again
                const told = [
                    ran(a, 'keep'),
                    ran(a, 'open'),
                    ran(b, 'open'),
                    ranTimed(vm, [b, 'keep', home, path, 'kept by b']),
                    ran(b, 'forget'),
                    ran(a, 'open'),
                ];
                return {
                    built: built.map((one) => one.startsWith(`${builds}/`)),
                    held: lookalikesHold(vm, path),
                    path,
                    told,
                };
            } finally {
                vm.run([security, 'delete-keychain', path]);
            }
        });

        // Then - the other build is refused every act as untrusted at once, and the builder reads its own value whole
        const untrusted = (item: string) => `keychain.untrusted: ${item} in ${result.value.path}`;
        expect(result.value).toStrictEqual({
            built: [true, true],
            held: whole(),
            path: result.value.path,
            told: [
                ['kept', true],
                ['kept', true],
                [untrusted('vault.a'), true],
                [untrusted('vault.a'), true],
                [untrusted('sh.spwn.next'), true],
                ['kept', true],
            ],
        });
    }, 120_000);
});
