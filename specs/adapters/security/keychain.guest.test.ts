import { background } from '@spwn/core/kernel/confirmation/context';
import { hold } from '@spwn/core/kernel/secret/value';
import { createSystem, realKernel } from '@spwn/core/engine/system';
import type { Ran } from '@spwn/core/engine/system/contract';
import { keychainFile } from '@spwn/core/engine/vault';
import type { Keychain } from '@spwn/core/engine/vault';
import { guest, guestMarker } from '@spwn/emulate/shim';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const context = background();
const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: the programs of the guest, run through the one door over the real kernel, as the shipped engine runs them.
const programs = createSystem(
    realKernel((code) => {
        throw new Error('the process was asked to end', { cause: code });
    }),
).programs;

// value: a home of the run's own, under which every keychain of the run is made and taken away.
const home = mkdtempSync('/tmp/vault-security-');
const keychains = join(home, 'Library', 'Keychains');
mkdirSync(keychains, { recursive: true });
const made: string[] = [];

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

// invariant: a keychain of the run is a file of its home, never named `login.keychain-db`, made with a throwaway
// password and left unlocked until a proof locks it, then deleted when the run ends.
async function keychainOfTheRun(): Promise<string> {
    const path = join(keychains, `proof-${String(made.length)}.keychain-db`);
    made.push(path);
    const created = await securitySaid(['-i'], `create-keychain -p throwaway "${path}"\n`);
    const settled = await securitySaid(['set-keychain-settings', path]);
    if (created.exit !== 0 || settled.exit !== 0) {
        throw new Error(`the keychain of the run was not made: ${created.errors} ${settled.errors}`);
    }
    return path;
}

async function opened(keychain: Keychain, item: string): Promise<string> {
    try {
        return decoder.decode((await keychain.open(context, item)).reveal());
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

async function failure(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
    return 'no failure';
}

afterAll(async () => {
    for (const path of made) {
        await failure(async () => await securitySaid(['delete-keychain', path]));
    }
    rmSync(home, { force: true, recursive: true });
});

describe('keychain.guest', () => {
    test('the keychain in a file keeps as the vault says, beside the items of other services, on the real security', async () => {
        // Given - a marked throwaway guest, and a keychain of the run holding an item of each other service
        if (!guest(guestMarker)) {
            throw new Error('refused: the real security runs for a proof on a marked throwaway guest alone');
        }
        if (process.platform !== 'darwin') {
            const keys = keychainFile(programs, join(keychains, 'login.keychain-db'));
            expect(await failure(async () => await keys.forget(context))).toContain('/usr/bin/security');
            return;
        }
        const path = await keychainOfTheRun();
        for (const service of others) {
            await securitySaid(['-i'], `add-generic-password -U -s ${service} -a vault.deploy-token -w "kept by ${service}" "${path}"\n`);
        }
        const keys = keychainFile(programs, path);
        const long = Uint8Array.from({ length: 1500 }, (_, at) => (at * 89 + 7) % 256);

        // When - values of every byte are kept and opened, one kept again, the keychain locked and unlocked, an item
        // dropped and the rest forgotten
        await keys.keep(context, 'vault.a', hold('a', encoder.encode('one\nline "and" a \\')));
        await keys.keep(context, 'vault.long', hold('long', long));
        await keys.keep(context, 'vault.a', hold('a', encoder.encode('again')));
        const read = [await opened(keys, 'vault.a'), (await keys.open(context, 'vault.long')).reveal()];
        await securitySaid(['lock-keychain', path]);
        const locked = [
            await failure(async () => await keys.keep(context, 'vault.b', hold('b', encoder.encode('v')))),
            await opened(keys, 'vault.a'),
        ];
        await keys.drop(context, 'vault.a');
        await keys.drop(context, 'vault.a');
        const forgotten = [await keys.forget(context), await keys.forget(context)];
        await securitySaid(['-i'], `unlock-keychain -p throwaway "${path}"\n`);
        const left = await Promise.all(
            others.map(async (service) => {
                const ran = await securitySaid(['find-generic-password', '-s', service, '-a', 'vault.deploy-token', '-w', path]);
                return ran.output;
            }),
        );

        // Then - each value read whole, a locked keychain kept and opened nothing yet let the items go, each counted
        // once, and every other service's item is whole
        expect(read).toStrictEqual(['again', long]);
        expect(locked).toStrictEqual([
            expect.stringMatching(/^the keychain refused to keep vault\.b \(exit 36\): /u),
            'the keychain refused to open vault.a (exit 36): no word',
        ]);
        expect(forgotten).toStrictEqual([1, 0]);
        expect(left).toStrictEqual(others.map((service) => `kept by ${service}\n`));
    });

    test('a keychain that is not there is never read as one that holds nothing, on the real security', async () => {
        // Given - a marked throwaway macOS guest, and the place of a login keychain in a home that holds none
        if (!guest(guestMarker)) {
            throw new Error('refused: the real security runs for a proof on a marked throwaway guest alone');
        }
        const path = join(keychains, 'login.keychain-db');
        const keys = keychainFile(programs, path);

        // When - the program's items are forgotten there, an item dropped and one opened
        const said = [
            await failure(async () => await keys.forget(context)),
            await failure(async () => await keys.drop(context, 'vault.a')),
            await opened(keys, 'vault.a'),
        ];

        // Then - each fails: on macOS saying no keychain is at the path, elsewhere that `security` could not run
        const missing = `no keychain is at ${path} (exit 50): security: SecKeychainCopySettings ${path}: The specified keychain could not be found.`;
        expect(said).toStrictEqual(
            process.platform === 'darwin'
                ? [missing, missing, missing]
                : said.map(() => expect.stringContaining('/usr/bin/security')),
        );
    });
});
