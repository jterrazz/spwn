import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const tree = fileURLToPath(new URL('../../../', import.meta.url));
const sealed = fileURLToPath(new URL('../__setup__/sealed.ts', import.meta.url));
const keychain = fileURLToPath(new URL('../__setup__/keychain.ts', import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), 'sign-'));

afterAll(() => {
    rmSync(scratch, { force: true, recursive: true });
});

// value: what `make sign` answers for a program, run with no identity in its environment.
function signed(program: string): {
    readonly exitCode: number;
    readonly said: string;
    readonly told: string;
} {
    const run = Bun.spawnSync(
        ['make', '--no-print-directory', '-s', '-C', tree, 'sign', `PROGRAM=${program}`],
        { env: { PATH: `${dirname(process.execPath)}:/usr/bin:/bin` } },
    );
    return { exitCode: run.exitCode, said: run.stderr.toString(), told: run.stdout.toString() };
}

// value: what `make sign` answers for a program, run in the HOME given with no identity named; `after` runs however
// it ended.
function signedIn(
    home: string,
    program: string,
    after: () => unknown,
): { readonly exitCode: number; readonly said: string; readonly told: string } {
    try {
        const run = Bun.spawnSync(
            ['make', '--no-print-directory', '-s', '-C', tree, 'sign', `PROGRAM=${program}`],
            { env: { HOME: home, PATH: `${dirname(process.execPath)}:/usr/bin:/bin` } },
        );
        return { exitCode: run.exitCode, said: run.stderr.toString(), told: run.stdout.toString() };
    } finally {
        after();
    }
}

// invariant: the identity signs what runs no code but its own, and nothing else: a keychain item trusts the signature,
// so a program that still reads a switch of Bun, signed, is one any program of the user drives to read it.
describe('sign', () => {
    test('refuses to sign a program that names a switch of Bun, before any signature', () => {
        // Given - a program built from a runtime that still reads a switch
        const program = join(scratch, 'open');
        writeFileSync(program, 'a runtime that reads BUN_OPTIONS');

        // When - make sign is asked to sign it
        const answered = signed(program);

        // Then - it is refused by the switch it names, and nothing is said of a signature
        expect({ exitCode: answered.exitCode, told: answered.told }).toStrictEqual({
            exitCode: 2,
            told: '',
        });
        expect(answered.said).toContain(
            `refused: ${program} names BUN_OPTIONS, a switch of Bun that runs a file inside the program before its own code: no shipped program is built from a runtime that reads it\n`,
        );
    });

    test('signs what it is given alone, and refuses a run given nothing', () => {
        // Given - what make would run for a program alone, and a run with no word at all
        const make = ['make', '--no-print-directory', '-C', tree];
        const planned = Bun.spawnSync([...make, '-n', 'sign', 'PROGRAM=/given/engine']);
        const empty = Bun.spawnSync([...make, '-s', 'sign']);

        // Then - one signature is planned, the program's, and the empty run says what it is given
        expect(planned.stdout.toString().split('/usr/bin/codesign --force')).toHaveLength(2);
        expect(empty.exitCode).toBe(2);
        expect(empty.stderr.toString()).toContain('refused: make sign is given PROGRAM=');
    });

    test('the seal refuses a run given no program', () => {
        // Given - the seal make sign asks, run with no word at all
        const run = Bun.spawnSync([process.execPath, sealed], { env: {} });

        // Then - it says what it is given
        expect({ exitCode: run.exitCode, said: run.stderr.toString() }).toStrictEqual({
            exitCode: 1,
            said: 'refused: the seal is given the program about to be signed\n',
        });
    });

    test('goes on to the signature for a program that names none', () => {
        // Given - a program that names no switch, and no identity
        const program = join(scratch, 'sealed');
        writeFileSync(program, 'a runtime struck of its switches');

        // Then - it is passed to the signature, which leaves it ad hoc and says so
        expect(signed(program)).toStrictEqual({
            exitCode: 0,
            said: '',
            told: `ad hoc: ${program} is signed by no identity, so no other build opens what it keeps in the keychain, nor it theirs; SPWN_SIGNING_IDENTITY names one of the keychain search list, "Spwn Dev"\n`,
        });
    });

    // invariant: the command line the bundle ships, `Resources/bin/spwn`, is signed as the engine is, by the engine's
    // identity under the hardened runtime, with an identifier of its own, so it opens nothing the engine keeps in the
    // keychain; a command line that still names a switch of Bun is refused before any signature (QA-FINAL's N1).
    test('refuses to sign a command line that names a switch of Bun, and signs one that names none as the command line', () => {
        // Given - a command line built from a runtime that still reads a switch, and one struck of them
        const open = join(scratch, 'open-cli');
        writeFileSync(open, 'a runtime that reads BUN_OPTIONS');
        const sealedCli = join(scratch, 'sealed-cli');
        writeFileSync(sealedCli, 'a runtime struck of its switches');

        // When - make sign is asked to sign each as the command line
        const answered = [open, sealedCli].map((program) => {
            const run = Bun.spawnSync(
                ['make', '--no-print-directory', '-s', '-C', tree, 'sign', `CLI=${program}`],
                { env: { PATH: `${dirname(process.execPath)}:/usr/bin:/bin` } },
            );
            return {
                exitCode: run.exitCode,
                said: run.stderr.toString(),
                told: run.stdout.toString(),
            };
        });

        // Then - the first is refused by the switch it names, the second goes to the signature, ad hoc here
        expect({ exitCode: answered[0]?.exitCode, told: answered[0]?.told }).toStrictEqual({
            exitCode: 2,
            told: '',
        });
        expect(answered[0]?.said).toContain(`refused: ${open} names BUN_OPTIONS`);
        expect(answered[1]).toStrictEqual({
            exitCode: 0,
            said: '',
            told: `ad hoc: ${sealedCli} is signed by no identity; SPWN_SIGNING_IDENTITY names one of the keychain search list, "Spwn Dev"\n`,
        });
    });

    test('the signing keychain gives no identity to a HOME that does not hold it', () => {
        // Given - a HOME with no signing keychain, and the run given no HOME at all
        const home = mkdtempSync(join(scratch, 'home-'));

        // When - the identity is asked of each
        const asked = [home, ''].map((given) => {
            const run = Bun.spawnSync([process.execPath, keychain, given], { env: {} });
            return {
                exitCode: run.exitCode,
                said: run.stderr.toString(),
                told: run.stdout.toString(),
            };
        });

        // Then - neither names one, and the signature stays ad hoc
        expect(asked).toStrictEqual([
            { exitCode: 0, said: '', told: '' },
            { exitCode: 0, said: '', told: '' },
        ]);
    });

    test('refuses a signing keychain kept without its password, before any signature', () => {
        // Given - a HOME whose signing keychain is there and its password is not
        const home = mkdtempSync(join(scratch, 'home-'));
        const chain = join(home, 'Library/Keychains/spwn-signing.keychain-db');
        mkdirSync(dirname(chain), { recursive: true });
        writeFileSync(chain, 'a keychain');

        // When - the identity is asked of it
        const run = Bun.spawnSync([process.execPath, keychain, home], { env: {} });

        // Then - it is refused by the file it misses
        expect({
            exitCode: run.exitCode,
            said: run.stderr.toString(),
            told: run.stdout.toString(),
        }).toStrictEqual({
            exitCode: 1,
            said: `refused: ${chain} is kept without its password, ${join(home, '.config/spwn-signing/keychain-password')}, so nothing can be signed by it; the owner's import writes both again\n`,
            told: '',
        });
    });

    // invariant: the engine is signed asking the hardened runtime for its JIT alone: no unsigned executable memory, no
    // library of another signer, no variable of dyld. A weaker one is the owner's to grant, with what was measured
    // (PLAN-TS section 9, "The release build needs the JIT entitlements").
    test("asks the hardened runtime for the engine's JIT and for nothing else", () => {
        // Given - the entitlements every signature of the engine is made with
        const asked = readFileSync(join(tree, 'app/engine/engine.entitlements'), 'utf8');
        const granted = [...asked.matchAll(/<key>(?<key>[^<]+)<\/key>\s*<(?<value>\w+)\/>/gu)];

        // Then - each key it holds is read with its value, and it names the JIT alone, granted
        expect(granted).toHaveLength(asked.split('<key>').length - 1);
        expect(
            granted.map((found) => `${found.groups?.key ?? ''}=${found.groups?.value ?? ''}`),
        ).toStrictEqual(['com.apple.security.cs.allow-jit=true']);
    });

    test("asks the hardened runtime for the command line's JIT and for nothing else", () => {
        // Given - the entitlements every signature of the command line is made with
        const asked = readFileSync(join(tree, 'app/cli/spwn.entitlements'), 'utf8');
        const granted = [...asked.matchAll(/<key>(?<key>[^<]+)<\/key>\s*<(?<value>\w+)\/>/gu)];

        // Then - each key it holds is read with its value, and it names the JIT alone, granted
        expect(granted).toHaveLength(asked.split('<key>').length - 1);
        expect(
            granted.map((found) => `${found.groups?.key ?? ''}=${found.groups?.value ?? ''}`),
        ).toStrictEqual(['com.apple.security.cs.allow-jit=true']);
    });
});

// value: the suites only a Mac runs, its own codesign reading what make sign signed.
const onAMac = process.platform === 'darwin' ? describe : describe.skip;

// invariant: on a Mac, the door and the engine are signed by one identity, so the engine's library validation loads the
// door it embeds: both carry the Team ID of the build's Developer ID, or both none, ad hoc (PLAN-TS amendment 118,
// SMOKE-REAL's second run, S1). The door is the one this Mac linked, the engine the one make darwin built here.
onAMac('sign on a Mac', () => {
    test('a door and an engine signed by make sign carry the one same Team ID, or none both', () => {
        // Given - copies of the door linked here and of the engine built here
        const door = join(scratch, 'door.dylib');
        const engine = join(scratch, 'engine');
        copyFileSync(
            join(tree, '.artifacts/door/target/aarch64-apple-darwin/release/libdoor.dylib'),
            door,
        );
        copyFileSync(join(tree, '.artifacts/bun/darwin-arm64/engine'), engine);

        // When - make sign signs both, as make darwin does, in the HOME of the run
        const run = Bun.spawnSync(
            [
                'make',
                '--no-print-directory',
                '-s',
                '-C',
                tree,
                'sign',
                `DOOR=${door}`,
                `PROGRAM=${engine}`,
            ],
            { env: { HOME: homedir(), PATH: `${dirname(process.execPath)}:/usr/bin:/bin` } },
        );
        const teams = [door, engine].map((file) => {
            const shown = Bun.spawnSync(['/usr/bin/codesign', '-dv', file]).stderr.toString();
            return /^TeamIdentifier=(?<team>.*)$/mu.exec(shown)?.groups?.team ?? '';
        });

        // Then - both are signed, by one Team ID
        expect(run.exitCode).toBe(0);
        expect(teams[0]).not.toBe('');
        expect(teams[0]).toBe(teams[1]);
    }, 120_000);

    // invariant: a Mac whose HOME holds the signing keychain signs every program make darwin ships by its Developer ID:
    // the engine, the guard beside it and the command line carry its Team ID, never ad hoc (plan amendment 128 (b),
    // QA-REAL's N4, QA-FINAL's N1).
    test('the engine, the guard and the command line make darwin ships carry the Team ID of the signing keychain, where the HOME holds it', () => {
        // Given - the programs make darwin placed here, and whether this HOME holds the signing keychain
        const kept =
            Bun.file(join(homedir(), 'Library/Keychains/spwn-signing.keychain-db')).size > 0;
        const shipped = ['engine', 'spwn-supervise', 'spwn'].map((name) =>
            join(tree, '.artifacts/bun/darwin-arm64', name),
        );

        // When - codesign reads the Team ID of each
        const teams = shipped.map((file) => {
            const shown = Bun.spawnSync(['/usr/bin/codesign', '-dv', file]).stderr.toString();
            return /^TeamIdentifier=(?<team>.*)$/mu.exec(shown)?.groups?.team ?? 'not set';
        });

        // Then - with the keychain, all carry the one Team ID; without it, all are ad hoc
        expect(teams[1]).toBe(teams[0]);
        expect(teams[2]).toBe(teams[0]);
        expect(teams[0] !== 'not set').toBe(kept);
    });

    // invariant: a Mac whose HOME holds the signing keychain stops the build whenever the identity resolves to none the
    // keychain search list holds, whatever SPWN_SIGNING_IDENTITY says: a stale name in the environment never leaves a
    // program ad hoc beside the Developer ID (plan amendment 132, QA-FIX-2's read 1 and 2).
    test('a HOME that holds the signing keychain stops make sign when the identity named is none the search list holds', () => {
        // Given - a HOME whose signing keychain is there, and a name no keychain of the search list holds
        const home = mkdtempSync(join(scratch, 'held-'));
        const chain = join(home, 'Library/Keychains/spwn-signing.keychain-db');
        mkdirSync(dirname(chain), { recursive: true });
        writeFileSync(chain, 'a keychain');
        const program = join(scratch, 'named');
        writeFileSync(program, 'a runtime struck of its switches');

        // When - make sign is asked to sign a program there, under that name
        const run = Bun.spawnSync(
            ['make', '--no-print-directory', '-s', '-C', tree, 'sign', `PROGRAM=${program}`],
            {
                env: {
                    HOME: home,
                    PATH: `${dirname(process.execPath)}:/usr/bin:/bin`,
                    SPWN_SIGNING_IDENTITY: 'Spwn Nobody proof',
                },
            },
        );

        // Then - it stops, says why, and says nothing of an ad hoc signature
        expect({ exitCode: run.exitCode, told: run.stdout.toString() }).toStrictEqual({
            exitCode: 2,
            told: '',
        });
        expect(run.stderr.toString()).toContain(
            `refused: ${chain} is held, and the identity resolves to none the keychain search list holds, whatever SPWN_SIGNING_IDENTITY says, so nothing is signed rather than signed ad hoc\n`,
        );
    });

    // invariant: with no identity, make sign-app signs the application whole ad hoc after the build's last edit to it, so
    // a bundle whose Info.plist changed after Tauri's ad hoc signature is one codesign accepts (plan amendment 191,
    // MAC-BENCH-FIX: a gate host with no Developer ID refused every app build-app.sh made).
    test('an application edited after its ad hoc signature is signed whole again by make sign-app, where no identity is held', () => {
        // Given - an application signed ad hoc as Tauri signs it, then its Info.plist edited, in a HOME with no keychain
        const home = mkdtempSync(join(scratch, 'adhoc-'));
        const app = join(scratch, 'Edited.app');
        mkdirSync(join(app, 'Contents/MacOS'), { recursive: true });
        copyFileSync('/usr/bin/true', join(app, 'Contents/MacOS/Edited'));
        writeFileSync(
            join(app, 'Contents/Info.plist'),
            '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>CFBundleExecutable</key><string>Edited</string><key>CFBundleIdentifier</key><string>sh.spwn.proof.edited</string><key>NSLocalNetworkUsageDescription</key><string>Spwn reaches machines.</string></dict></plist>\n',
        );
        const tauri = Bun.spawnSync(['/usr/bin/codesign', '--force', '-s', '-', app]);
        const edited = Bun.spawnSync([
            '/usr/bin/plutil',
            '-replace',
            'NSLocalNetworkUsageDescription',
            '-string',
            'Spwn Next reaches machines.',
            join(app, 'Contents/Info.plist'),
        ]);

        // When - make sign-app signs it, with no identity named, then codesign checks it as build-app.sh does
        const run = Bun.spawnSync(
            ['make', '--no-print-directory', '-s', '-C', tree, 'sign-app', `APP=${app}`],
            { env: { HOME: home, PATH: `${dirname(process.execPath)}:/usr/bin:/bin` } },
        );
        const verified = Bun.spawnSync([
            '/usr/bin/codesign',
            '--verify',
            '--deep',
            '--strict',
            app,
        ]);

        // Then - the application is signed whole ad hoc, says so, and verifies
        expect({ edited: edited.exitCode, tauri: tauri.exitCode }).toStrictEqual({
            edited: 0,
            tauri: 0,
        });
        expect({
            exitCode: run.exitCode,
            told: run.stdout.toString(),
            verified: verified.exitCode,
            verifiedSaid: verified.stderr.toString(),
        }).toStrictEqual({
            exitCode: 0,
            told: `ad hoc: ${app} is signed whole ad hoc, by no identity; SPWN_SIGNING_IDENTITY names one of the keychain search list\n`,
            verified: 0,
            verifiedSaid: '',
        });
    });

    test('a HOME whose signing keychain opens and holds no Developer ID stops make sign', () => {
        // Given - a HOME whose signing keychain is a real one, opened by the password kept beside it, holding no identity
        const home = mkdtempSync(join(scratch, 'empty-'));
        const chain = join(home, 'Library/Keychains/spwn-signing.keychain-db');
        const secret = join(home, '.config/spwn-signing/keychain-password');
        mkdirSync(dirname(chain), { recursive: true });
        mkdirSync(dirname(secret), { recursive: true });
        writeFileSync(secret, 'throwaway\n', { mode: 0o600 });
        const program = join(scratch, 'emptied');
        writeFileSync(program, 'a runtime struck of its switches');
        const made = Bun.spawnSync([
            '/usr/bin/security',
            'create-keychain',
            '-p',
            'throwaway',
            chain,
        ]);
        // When - make sign is asked to sign a program there, with no identity named
        const run = signedIn(home, program, () =>
            Bun.spawnSync(['/usr/bin/security', 'delete-keychain', chain]),
        );

        // Then - it stops by the keychain's refusal, and says nothing of an ad hoc signature
        expect(made.exitCode).toBe(0);
        expect({ exitCode: run.exitCode, told: run.told }).toStrictEqual({
            exitCode: 2,
            told: '',
        });
        expect(run.said).toContain(
            `refused: ${chain} opens and holds no Developer ID Application identity, so nothing is signed rather than signed ad hoc; the owner's import writes it again\n`,
        );
    });
});
