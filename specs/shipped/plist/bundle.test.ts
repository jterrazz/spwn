import { accessSync, constants, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

import { channels } from '../../../core/kernel/program/channels.ts';
import type { Channel } from '../../../core/kernel/program/channels.ts';
import {
    bundleOf,
    catalogue,
    everySaid,
    fixtureSaid,
    notices,
    sentence,
    stringOf,
} from './__setup__/plist.ts';

const all = Object.keys(channels).filter((one): one is Channel => one in channels);

// value: the Team ID codesign reads of a signed file, `not set` for one signed ad hoc.
function teamOf(file: string): string {
    const shown = Bun.spawnSync(['/usr/bin/codesign', '-dv', file]).stderr.toString();
    return /^TeamIdentifier=(?<team>.*)$/mu.exec(shown)?.groups?.team ?? 'not set';
}

// value: the identifier codesign reads of a signed file.
function identifierOf(file: string): string | undefined {
    return /^Identifier=(?<id>.*)$/mu.exec(
        Bun.spawnSync(['/usr/bin/codesign', '-dv', file]).stderr.toString(),
    )?.groups?.id;
}

// value: the words a channel's door wraps a key of the enclave under, and the socket its app dials from the home.
function doorOf(one: Channel): string {
    return `${channels[one].id} door: this wrapping is a key of this Mac's enclave`;
}

function socketOf(one: Channel): string {
    return `.local/state/${channels[one].leaf}/engine.sock`;
}

describe('bundle', () => {
    // invariant: each channel's bundle is named by its channel's words alone, so two apps of two channels stand on one
    // Mac side by side, each with its own stores, its own login item and its own grants.
    test.each(all)(
        "%s: the bundle is named, identified and run by its channel's words",
        (channel) => {
            // Given - the Info.plist of the app the channel's script built, which must be there
            const { bundled, program } = bundleOf(channel);
            expect(existsSync(bundled)).toBe(true);
            const plist = readFileSync(bundled, 'utf8');

            // Then - its name, its identifier and its program are the channel's
            const words = channels[channel];
            expect(
                ['CFBundleName', 'CFBundleIdentifier', 'CFBundleExecutable'].map((key) =>
                    stringOf(plist, key),
                ),
            ).toStrictEqual([words.app, words.id, words.leaf]);
            expect(existsSync(program)).toBe(true);
        },
    );

    // invariant: the sentence macOS shows in the Local Network prompt names the app of the bundle: the release's Spwn
    // invariant: says the template's sentence as written, next's Spwn Next names itself (plan amendment 191).
    test.each(all)(
        "%s: a built bundle carries the Local Network usage sentence of its template, in its app's name",
        (channel) => {
            // Given - the Info.plist of the app the channel's script built
            const plist = readFileSync(bundleOf(channel).bundled, 'utf8');

            // Then - the template's sentence was merged into the bundle's own, naming the channel's app
            expect(stringOf(plist, 'NSLocalNetworkUsageDescription')).toBe(
                sentence.replace(/^Spwn\b/v, channels[channel].app),
            );
        },
    );

    // invariant: the Dock icon ships in every appearance: the bundle holds the compiled catalogue and names it, and keeps
    // the `.icns` named by CFBundleIconFile beside it for the systems and the tools that read no catalogue.
    test.each(all)(
        '%s: the bundle holds the icon catalogue and names it beside its icns',
        (channel) => {
            // Given - the Info.plist and the resources of the app the channel's script built
            const { app, bundled, bundledCatalogue } = bundleOf(channel);
            const plist = readFileSync(bundled, 'utf8');

            // Then - the catalogue is the committed one, both keys are set, and the icns is there
            expect(readFileSync(bundledCatalogue).equals(readFileSync(catalogue))).toBe(true);
            expect(stringOf(plist, 'CFBundleIconName')).toBe('AppIcon');
            expect(stringOf(plist, 'CFBundleIconFile')).toBe('icon.icns');
            expect(existsSync(`${app}/Contents/Resources/icon.icns`)).toBe(true);
        },
    );

    // invariant: the license of each part of another person ships inside the app, under the name macOS shows in the
    // About window, and the signature of the app covers it.
    test.each(all)(
        '%s: the bundle holds the licenses of others, and its signature names their file',
        (channel) => {
            // Given - the file of the app the channel's script built, and the files its signature seals
            const { app, bundledNotices } = bundleOf(channel);
            const sealed = readFileSync(`${app}/Contents/_CodeSignature/CodeResources`, 'utf8');

            // Then - it is the committed one, sealed with the rest
            expect(readFileSync(bundledNotices).equals(readFileSync(notices))).toBe(true);
            expect(sealed).toContain('<key>Resources/Credits.rtf</key>');
        },
    );

    // invariant: the engine of a release carries the guests' programs, each packed beside its sum, so the app installed
    // invariant: makes a machine (PREVIEW-FIX, the preview of 2026-12-06's finding 3).
    test.each(all)(
        "%s: the bundle's engine carries the guest's program of Linux and of macOS, each with its sum",
        (channel) => {
            // Given - the engine of the app the channel's script built, read as it is
            const { engine } = bundleOf(channel);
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
        },
    );

    test.each(all)(
        '%s: the bundle installed is a release build: its window holds no fixture, so it draws the engine',
        (channel) => {
            // Given - the program of the app the channel's script built, the page it serves held in it as written
            const held = readFileSync(bundleOf(channel).program).toString('latin1');

            // Then - it holds the window every build draws, and not one sentence of the fixture (amendment 136 (a))
            expect(held).toContain(everySaid);
            expect(held).not.toContain(fixtureSaid);
        },
    );

    // invariant: the bundle ships the command line as its own program beside the engine: the window's terminal and
    // command run `Resources/bin/spwn`, which answers `machines ssh`, where the engine refuses every word but its own
    // internal forms (QA-FINAL's N1).
    test.each(all)(
        '%s: the bundle holds its engine and its command line, and the command line is the one that answers machines ssh',
        (channel) => {
            // Given - the two programs of the bundle, each runnable
            const { commandLine, engine } = bundleOf(channel);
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
        },
    );

    // invariant: each program of a bundle was baked as the bundle's channel, whatever it is signed or named as: the door
    // its engine embeds wraps its keys under the channel's id, and the app dials the engine on the channel's socket;
    // neither holds another channel's, so a release never reaches next's keychain or engine.
    test.each(all)(
        "%s: the engine's door and the app's socket were baked as the channel, and hold no other channel's",
        (channel) => {
            // Given - the engine and the app's program of the channel's bundle, read as they are
            const { engine, program } = bundleOf(channel);
            const door = readFileSync(engine).toString('latin1');
            const app = readFileSync(program).toString('latin1');
            const others = all.filter((one) => one !== channel);

            // Then - each holds its own channel's words, and none of another's
            expect({
                app: app.includes(socketOf(channel)),
                door: door.includes(doorOf(channel)),
                othersApp: others.filter((one) => app.includes(socketOf(one))),
                othersDoor: others.filter((one) => door.includes(doorOf(one))),
            }).toStrictEqual({ app: true, door: true, othersApp: [], othersDoor: [] });
        },
    );

    // invariant: the command line of a bundle was baked as its channel: closed, it sends the owner to its own command,
    // never to another channel's (SPACES-3 read, finding 3), and names its app by the name the bundle was built with,
    // the release `Spwn` and next `Spwn Next` (plan amendment 191). It is run once, in a home made for the run.
    test.each(all)(
        "%s: the bundle's command line, asked with its app closed, names the bundle's app and says to open the channel's own command",
        (channel) => {
            // Given - the bundle's command line, its app's name in its Info.plist, and a home where no engine answers
            const { bundled, commandLine } = bundleOf(channel);
            const name = stringOf(readFileSync(bundled, 'utf8'), 'CFBundleName');
            const home = mkdtempSync(join(tmpdir(), 'spwn-bundle-'));

            // When - it is asked its machines, which its engine alone answers
            const asked = Bun.spawnSync([commandLine, 'machines', 'list'], {
                env: { HOME: home, PATH: '/usr/bin:/bin' },
            });
            rmSync(home, { force: true, recursive: true });

            // Then - it says the app of that name is not open, and to open it by the channel's leaf
            expect(name).toBe(channels[channel].app);
            expect({ exit: asked.exitCode, stderr: asked.stderr.toString() }).toStrictEqual({
                exit: 3,
                stderr: `${name} is not open\n  repair: open it: ${channels[channel].leaf} open\n`,
            });
        },
    );

    // invariant: the doctor of a bundle, which answers with its app closed, names the app by the name the bundle was
    // built with, and its command by the channel's leaf (plan amendment 191).
    test.each(all)(
        "%s: the bundle's doctor, asked with its app closed, names the bundle's app",
        (channel) => {
            // Given - the bundle's command line, its app's name in its Info.plist, and a home where no engine answers
            const { bundled, commandLine } = bundleOf(channel);
            const name = stringOf(readFileSync(bundled, 'utf8'), 'CFBundleName');
            const home = mkdtempSync(join(tmpdir(), 'spwn-bundle-'));

            // When - it is asked the doctor as data, with no program of it on PATH
            const asked = Bun.spawnSync([commandLine, 'doctor', '--json'], {
                env: { HOME: home, PATH: '/usr/bin:/bin' },
            });
            rmSync(home, { force: true, recursive: true });

            // Then - it says no terminal runs that app, the channel's leaf on no PATH, and that app is not open
            const said = asked.stdout.toString();
            expect({
                closed: said.includes(
                    `"says":"${name} is not open, so the records of its memory, the program that runs its machines`,
                ),
                installed: said.includes(
                    `no program named ${channels[channel].leaf} is on PATH, so a terminal cannot run ${name}"`,
                ),
                name,
            }).toStrictEqual({ closed: true, installed: true, name: channels[channel].app });
        },
    );

    // invariant: every program built from the TypeScript carries the whole table of the channels as data, and says
    // only its own channel's row (design/SPACES.md, "The table is data, never said"): another channel's words lie twice
    // in its engine and in its command line, once in the source and once in the bytecode Bun keeps beside it, and once
    // in the page the app's own program holds.
    test.each(all)(
        "%s: another channel's words lie in the bundle only as the table: twice in the engine and the command line, once in the app's page",
        (channel) => {
            // Given - the engine, the command line and the app's program of the channel's bundle, read as they are
            const { commandLine, engine, program } = bundleOf(channel);
            const held = [engine, commandLine, program].map((file) =>
                readFileSync(file).toString('latin1'),
            );

            // When - each word that names another channel alone is counted in each
            const counted = all
                .filter((one) => one !== channel)
                .flatMap((one) => {
                    const { app, id, leaf } = channels[one];
                    return [id, app, leaf].filter((word) => word.toLowerCase() !== 'spwn');
                })
                .map((word) => [word, held.map((text) => text.split(word).length - 1)] as const);

            // Then - each lies in each program as often as the table does, and nowhere else
            expect(counted).toStrictEqual(counted.map(([word]) => [word, [2, 2, 1]] as const));
            expect(counted.length).toBeGreaterThan(0);
        },
    );

    // invariant: every program inside the bundle carries the Team ID the bundle is signed by, the command line
    // included; where the HOME holds the signing keychain that Team ID is the Developer ID's, never ad hoc (plan
    // amendment 128 (b), QA-FINAL's N1).
    test.each(all)(
        '%s: the app, its engine, its guard and its command line carry one Team ID, set where the HOME holds the signing keychain',
        (channel) => {
            // Given - whether this HOME holds the signing keychain
            const { app, commandLine, engine, guard } = bundleOf(channel);
            const kept =
                Bun.file(join(homedir(), 'Library/Keychains/spwn-signing.keychain-db')).size > 0;

            // When - codesign reads the Team ID of each signed part
            const teams = [app, engine, guard, commandLine].map(teamOf);
            const [first = 'not set'] = teams;

            // Then - all carry the app's, and it is set exactly when the keychain is held
            expect(teams).toStrictEqual([first, first, first, first]);
            expect(first !== 'not set').toBe(kept);
        },
    );

    // invariant: each program inside is signed under the channel's id, so a keychain item one channel's engine keeps
    // never opens to the other's.
    test.each(all)(
        "%s: the engine, its guard and its command line are signed under the channel's id",
        (channel) => {
            // Given - the identifier codesign reads of each, and whether an identity signed them
            const { app, commandLine, engine, guard } = bundleOf(channel);
            const signed = teamOf(app) !== 'not set';
            const identifiers = [engine, guard, commandLine].map(identifierOf);

            // Then - none is under another channel's id, and each signed one is the channel's id and its part
            const { id } = channels[channel];
            const others = all
                .filter((one) => one !== channel)
                .map((one) => `${channels[one].id}.`);
            expect(
                identifiers.filter((one) => others.some((other) => (one ?? '').startsWith(other))),
            ).toStrictEqual([]);
            expect(signed ? identifiers : []).toStrictEqual(
                signed ? [`${id}.engine`, `${id}.supervise`, `${id}.cli`] : [],
            );
        },
    );
});
