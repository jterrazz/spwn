import { createSystem, realKernel } from '@spwn/core/engine/system';
import type { Ran } from '@spwn/core/engine/system/contract';
import { keychainFile } from '@spwn/core/engine/vault';
import type { Keychain } from '@spwn/core/engine/vault';
import { background } from '@spwn/core/kernel/confirmation/context';
import { hold } from '@spwn/core/kernel/secret/value';
import { settled } from '@spwn/test/double';
import { guest, guestMarker } from '@spwn/test/shim';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const context = background();
const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: the programs of the guest, run through the one door over the real kernel, as the shipped engine runs them.
const { programs } = createSystem(
    realKernel((code) => {
        throw new Error('the process was asked to end', { cause: code });
    }),
);

// value: a home of the run's own, under which every keychain of the run is made and taken away.
const home = mkdtempSync('/tmp/vault-security-');
const keychains = join(home, 'Library', 'Keychains');
mkdirSync(keychains, { recursive: true });
const made: string[] = [];

// value: whether this guest is macOS, the one system that has `security`.
const mac = process.platform === 'darwin';

// value: the services of the items laid beside the program's own, which no act of the vault may reach: the released
// Spwn's, a neighbour named like the program's, and another program's.
const others = ['sh.spwn', 'sh.spwn.next.other', 'com.other'] as const;

async function securitySaid(args: readonly string[], line = ''): Promise<Ran> {
    return await programs.run(context, {
        args,
        env: [],
        input: hold('laid', encoder.encode(line)),
        program: '/usr/bin/security',
    });
}

async function failure(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
    return 'no failure';
}

// invariant: a keychain of the run is a file of its home, never named `login.keychain-db`, made with a throwaway
// password and left unlocked until a proof locks it, then deleted when the run ends.
async function keychainOfTheRun(): Promise<string> {
    const path = join(keychains, `proof-${String(made.length)}.keychain-db`);
    made.push(path);
    const created = await securitySaid(['-i'], `create-keychain -p throwaway "${path}"\n`);
    const unlocked = await securitySaid(['set-keychain-settings', path]);
    if (created.exit !== 0 || unlocked.exit !== 0) {
        throw new Error(
            `the keychain of the run was not made: ${created.errors} ${unlocked.errors}`,
        );
    }
    for (const service of others) {
        await securitySaid(
            ['-i'],
            `add-generic-password -U -s ${service} -a vault.deploy-token -w "kept by ${service}" "${path}"\n`,
        );
    }
    return path;
}

async function opened(keychain: Keychain, item: string): Promise<string> {
    try {
        const value = await keychain.open(context, item);
        return decoder.decode(value.reveal());
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

async function othersHold(path: string): Promise<readonly string[]> {
    const held: string[] = [];
    for (const service of others) {
        const ran = await securitySaid([
            'find-generic-password',
            '-s',
            service,
            '-a',
            'vault.deploy-token',
            '-w',
            path,
        ]);
        held.push(ran.output);
    }
    return held;
}

// value: what the keychain answers through its acts on macOS: a value kept again and opened, a long value, a locked
// keychain keeping and opening, an item dropped twice, two forgettings, and the other services' items after.
async function acted(): Promise<readonly unknown[]> {
    const path = await keychainOfTheRun();
    const keys = keychainFile(programs, path);
    const long = Uint8Array.from({ length: 1500 }, (_, at) => (at * 89 + 7) % 256);
    await keys.keep(context, 'vault.a', hold('a', encoder.encode('one\nline "and" a \\')));
    await keys.keep(context, 'vault.long', hold('long', long));
    await keys.keep(context, 'vault.a', hold('a', encoder.encode('again')));
    const read = await keys.open(context, 'vault.long');
    const kept = [await opened(keys, 'vault.a'), read.reveal()];
    await securitySaid(['lock-keychain', path]);
    const locked = [
        await failure(async () => {
            await keys.keep(context, 'vault.b', hold('b', encoder.encode('v')));
        }),
        await opened(keys, 'vault.a'),
    ];
    await keys.drop(context, 'vault.a');
    await keys.drop(context, 'vault.a');
    const forgotten = [await keys.forget(context), await keys.forget(context)];
    await securitySaid(['-i'], `unlock-keychain -p throwaway "${path}"\n`);
    return [
        kept,
        locked.map((one) => one.replace(/: .*$/su, '')),
        forgotten,
        await othersHold(path),
    ];
}

afterAll(async () => {
    for (const path of made) {
        await failure(async () => await securitySaid(['delete-keychain', path]));
    }
    rmSync(home, { force: true, recursive: true });
});

describe('keychain.guest', () => {
    afterEach(settled);

    test('the keychain in a file keeps as the vault says, beside the items of other services, on the real security', async () => {
        // Given - a marked throwaway guest
        if (!guest(guestMarker)) {
            throw new Error(
                'refused: the real security runs for a proof on a marked throwaway guest alone',
            );
        }

        // When - the keychain acts on a keychain of the run on macOS, or forgets where no `security` is
        const keys = keychainFile(programs, join(keychains, 'login.keychain-db'));
        const answered = mac
            ? await acted()
            : [await failure(async () => await keys.forget(context))];

        // Then - each value read whole, a locked keychain kept and opened nothing yet let the items go, others whole
        const long = Uint8Array.from({ length: 1500 }, (_, at) => (at * 89 + 7) % 256);
        const wanted = mac
            ? [
                  ['again', long],
                  [
                      'the keychain refused to keep vault.b (exit 36)',
                      'the keychain refused to open vault.a (exit 36)',
                  ],
                  [1, 0],
                  others.map((service) => `kept by ${service}\n`),
              ]
            : answered.map((one) =>
                  String(one).includes('/usr/bin/security') ? one : 'no word of security',
              );
        expect(answered).toStrictEqual(wanted);
    });

    test('a keychain that is not there is never read as one that holds nothing, on the real security', async () => {
        // Given - a marked throwaway guest, and the place of a login keychain in a home that holds none
        if (!guest(guestMarker)) {
            throw new Error(
                'refused: the real security runs for a proof on a marked throwaway guest alone',
            );
        }
        const path = join(keychains, 'login.keychain-db');
        const keys = keychainFile(programs, path);

        // When - the program's items are forgotten there, an item dropped and one opened
        const said = [
            await failure(async () => await keys.forget(context)),
            await failure(async () => {
                await keys.drop(context, 'vault.a');
            }),
            await opened(keys, 'vault.a'),
        ];

        // Then - each fails: on macOS saying no keychain is at the path, elsewhere that `security` could not run
        const missing = `no keychain is at ${path} (exit 50): security: SecKeychainCopySettings ${path}: The specified keychain could not be found.`;
        const wanted = mac
            ? [missing, missing, missing]
            : said.map((one) => (one.includes('/usr/bin/security') ? one : 'no word of security'));
        expect(said).toStrictEqual(wanted);
    });
});
