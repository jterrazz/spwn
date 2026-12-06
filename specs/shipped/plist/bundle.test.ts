import { accessSync, constants, existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import {
    app,
    bundled,
    bundledCatalogue,
    catalogue,
    commandLine,
    demoSaid,
    engine,
    everySaid,
    guard,
    program,
    sentence,
    stringOf,
} from './__setup__/plist.ts';

// value: the Team ID codesign reads of a signed file, `not set` for one signed ad hoc.
function teamOf(file: string): string {
    const shown = Bun.spawnSync(['/usr/bin/codesign', '-dv', file]).stderr.toString();
    return /^TeamIdentifier=(?<team>.*)$/mu.exec(shown)?.groups?.team ?? 'not set';
}

describe('bundle', () => {
    test('a built bundle carries the Local Network usage sentence of its template', () => {
        // Given - the Info.plist of the app build-next.sh built, which must be there
        expect(existsSync(bundled)).toBe(true);
        const plist = readFileSync(bundled, 'utf8');

        // Then - the sentence was merged into the bundle's own
        expect(stringOf(plist, 'NSLocalNetworkUsageDescription')).toBe(sentence);
    });

    // invariant: the Dock icon ships in every appearance: the bundle holds the compiled catalogue and names it, and keeps
    // the `.icns` named by CFBundleIconFile beside it for the systems and the tools that read no catalogue.
    test('the bundle holds the icon catalogue and names it beside its icns', () => {
        // Given - the Info.plist and the resources of the app build-next.sh built
        const plist = readFileSync(bundled, 'utf8');

        // Then - the catalogue is the committed one, both keys are set, and the icns is there
        expect(readFileSync(bundledCatalogue).equals(readFileSync(catalogue))).toBe(true);
        expect(stringOf(plist, 'CFBundleIconName')).toBe('AppIcon');
        expect(stringOf(plist, 'CFBundleIconFile')).toBe('icon.icns');
        expect(existsSync(`${app}/Contents/Resources/icon.icns`)).toBe(true);
    });

    // invariant: the engine of a release carries the guests' programs, each packed beside its sum, so the app installed
    // invariant: makes a machine (PREVIEW-FIX, the preview of 2026-12-06's finding 3).
    test("the bundle's engine carries the guest's program of Linux and of macOS, each with its sum", () => {
        // Given - the engine of the app build-next.sh built, read as it is
        expect(existsSync(engine)).toBe(true);
        const held = readFileSync(engine).toString('latin1');

        // Then - both packed programs and both sums are embedded, by their names
        const names = [
            'linux-arm64.program.zst',
            'linux-arm64.sha256',
            'darwin-arm64.program.zst',
            'darwin-arm64.sha256',
        ];
        expect(names.filter((name) => !held.includes(name))).toStrictEqual([]);
    });

    test('the bundle installed as Spwn Next is a release: its window holds no demo, so it draws the engine', () => {
        // Given - the program of the app build-next.sh built, the page it serves held in it as written
        expect(existsSync(program)).toBe(true);
        const held = readFileSync(program).toString('latin1');

        // Then - it holds the window every build draws, and not one sentence of the demo (amendment 136 (a))
        expect(held).toContain(everySaid);
        expect(held).not.toContain(demoSaid);
    });

    // invariant: the bundle ships the command line as its own program beside the engine: the window's terminal and
    // command run `Resources/bin/spwn`, which answers `machines ssh`, where the engine refuses every word but its own
    // internal forms (QA-FINAL's N1).
    test('the bundle holds its engine and its command line, and the command line is the one that answers machines ssh', () => {
        // Given - the two programs of the bundle, each runnable
        for (const file of [engine, commandLine]) {
            accessSync(file, constants.X_OK);
        }

        // When - each is asked the session on a machine the window's terminal opens
        const asked = [commandLine, engine].map(
            (file) =>
                Bun.spawnSync([file, 'machines', 'ssh', '--help'], {
                    env: { HOME: homedir(), PATH: '/usr/bin:/bin' },
                }).exitCode,
        );

        // Then - the command line answers it, and the engine refuses it
        expect(asked).toStrictEqual([0, 2]);
    });

    // invariant: every program inside the bundle carries the Team ID the bundle is signed by, the command line
    // included; where the HOME holds the signing keychain that Team ID is the Developer ID's, never ad hoc (plan
    // amendment 128 (b), QA-FINAL's N1).
    test('the app, its engine, its guard and its command line carry one Team ID, set where the HOME holds the signing keychain', () => {
        // Given - whether this HOME holds the signing keychain
        const kept =
            Bun.file(join(homedir(), 'Library/Keychains/spwn-signing.keychain-db')).size > 0;

        // When - codesign reads the Team ID of each signed part
        const teams = [app, engine, guard, commandLine].map(teamOf);
        const [first = 'not set'] = teams;

        // Then - all carry the app's, and it is set exactly when the keychain is held
        expect(teams).toStrictEqual([first, first, first, first]);
        expect(first !== 'not set').toBe(kept);
    });
});
