import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { channels } from '../../../core/kernel/configuration/channels.ts';
import type { Channel } from '../../../core/kernel/configuration/channels.ts';
import { data, placeOf, preferences, state } from '../../../core/kernel/configuration/place.ts';
import { programPath } from '../../../core/machine/machine/internal/domain/program.ts';
import { Block } from '../../../core/plugin/block.ts';
import { filesOf, filesOnDisk } from '../../__setup__/files.ts';
import { installer, owedFile, retired, table, unbaked } from '../__setup__/channels.ts';
import { leafOf } from '../__setup__/rules/configured.ts';
import { stood } from '../__setup__/rules/oldprogram.ts';

const root = join(import.meta.dir, '..', '..', '..');
const all = Object.keys(channels).filter((one): one is Channel => one in channels);

// value: every two channels, each pair once.
const pairs = all.flatMap((one, at) => all.slice(at + 1).map((other) => [one, other] as const));

// value: whether one name is the other, or the other's under a separator: a folder, a dotted name or a word apart.
function within(one: string, other: string, separator: string): boolean {
    return (
        one === other ||
        other.startsWith(`${one}${separator}`) ||
        one.startsWith(`${other}${separator}`)
    );
}

function home(name: string): string | undefined {
    return name === 'HOME' ? '/homes/ada' : undefined;
}

// value: the names a channel owns in a home, each drawn from the table: its folders, its command, its keychain service
// and what its hosts end with.
function owned(channel: Channel): Readonly<Record<string, string>> {
    const at = placeOf(channel);
    return {
        data: data(home, at),
        hosts: at.hosts,
        keychain: at.keychain,
        preferences: preferences(at),
        program: at.program,
        state: state(home, at),
    };
}

// value: a tree of the suite's fixtures: the files given.
function fixture(given: Readonly<Record<string, string>>): ReturnType<typeof filesOf> {
    return filesOf(given);
}

describe('channels', () => {
    test('each channel is named by its app, its leaf and its id, and no two share one, nor one sits under the other', () => {
        // Given - every two channels of the table

        // Then - their apps differ, and no leaf is a folder of the other's, no id a dotted name under the other's
        expect(
            pairs.flatMap(([one, other]) => {
                const [a, b] = [channels[one], channels[other]];
                return [
                    a.app === b.app ? `${one} and ${other} share the app ${a.app}` : '',
                    within(a.leaf, b.leaf, '/')
                        ? `${one} and ${other} share the leaf ${a.leaf}`
                        : '',
                    within(a.id, b.id, '.') ? `${one} and ${other} share the id ${a.id}` : '',
                ].filter((said) => said !== '');
            }),
        ).toStrictEqual([]);
    });

    test("no channel takes a name of the old program's space", () => {
        // Given - the old program's leaf, and the prefix of every identifier it owns

        // Then - no id under it, and no leaf or app of its name
        expect(
            all.flatMap((one) => {
                const { app, id, leaf } = channels[one];
                return [
                    id.startsWith('com.jterrazz.')
                        ? `${one}: the id ${id} is the old program's`
                        : '',
                    leaf === stood || app.toLowerCase() === stood
                        ? `${one}: named as the old program`
                        : '',
                ].filter((said) => said !== '');
            }),
        ).toStrictEqual([]);
    });

    test('every name a channel owns in a home is drawn from the table, and is its own', () => {
        // Given - the names each channel owns

        // Then - no two channels own one of them
        expect(
            pairs.flatMap(([one, other]) => {
                const [mine, theirs] = [owned(one), owned(other)];
                return Object.keys(mine)
                    .filter((name) => mine[name] === theirs[name])
                    .map((name) => `${one} and ${other} own the same ${name}: ${mine[name] ?? ''}`);
            }),
        ).toStrictEqual([]);
        expect(programPath).toBe(`.local/bin/${placeOf('next').program}`);
    });

    test("no setting of a plugin writes in a folder of any channel's own", () => {
        // Given - a block for a file in each folder of each channel
        const blocks = all.flatMap((one) =>
            ['.config', '.local/state', '.local/share'].map(
                (folder) => `${folder}/${channels[one].leaf}/file`,
            ),
        );

        // Then - each is refused as Spwn's own
        expect(
            blocks.map(
                (file) =>
                    new Block({ comment: '#', file, lines: ['x'], mode: 0o600 }).sound()?.message ??
                    `${file} is written`,
            ),
        ).toStrictEqual(
            blocks.map((file) => `its file ${file} is in a folder Spwn keeps its own files in`),
        );
    });

    test("the installer writes each channel's words, as the table names them, the release unless named", () => {
        // Given - the installer, fetched alone, and its line for each channel it installs
        const text = filesOnDisk(root).read(installer) ?? '';
        const written = [
            ...text.matchAll(
                /^ {4}(?<channel>[a-z]+)\) program=(?<program>\S+); app="(?<app>[^"]+)\.app" ;;$/gmu,
            ),
        ].map(
            ({ groups }) =>
                `${groups?.channel ?? ''} ${groups?.program ?? ''} ${groups?.app ?? ''}`,
        );

        // Then - it writes every channel's command and app, and the release when no channel is named
        expect(written.toSorted()).toStrictEqual(
            all.map((one) => `${one} ${channels[one].leaf} ${channels[one].app}`).toSorted(),
        );
        expect(text).toMatch(/^channel="\$\{1:-release\}"$/mu);
    });

    test("every native build and every signature of the Makefile is handed its channel's words first", () => {
        // Given - the recipes that build, test or sign a native part, printed and not run, for each channel
        const recipes = all.map((channel) => ({
            channel,
            lines: Bun.spawnSync(
                [
                    'make',
                    '--no-print-directory',
                    '-n',
                    'door',
                    'door-test',
                    'darwin',
                    'mac-native',
                    'GUESTS=',
                    `CHANNEL=${channel}`,
                ],
                { cwd: root },
            )
                .stdout.toString()
                .replaceAll('\\\n', ' ')
                .split('\n')
                .filter((line) => /cargo (?:build|test)|--identifier /u.test(line)),
        }));

        // Then - each such line evaluates the channel's words before it builds or signs, and signs by its id
        expect(
            recipes.flatMap(({ channel, lines }) =>
                lines.filter(
                    (line) =>
                        !line.includes(
                            `words=$(bun specs/shipped/__setup__/words.ts ${channel}) && eval "$words"`,
                        ) ||
                        (line.includes('--identifier ') &&
                            !line.includes('--identifier "$SPWN_ID.')),
                ),
            ),
        ).toStrictEqual([]);
        expect(recipes.map(({ lines }) => lines.length > 4)).toStrictEqual(all.map(() => true));
    });

    test('each bundle is built as its channel, the release never with the features of development', () => {
        // Given - the scripts that build a bundle
        const read = (name: string): string =>
            filesOnDisk(root).read(`app/desktop/specs/bench/${name}`) ?? '';
        const [release, next, app, dev] = [
            'build-release.sh',
            'build-next.sh',
            'build-app.sh',
            'build-dev.sh',
        ].map(read);

        // Then - release and next build the app as their channel, with its words and no feature; dev is next's with `dev`
        expect(
            [release, next].map(
                (text) => /build-app\.sh" (?<channel>[a-z]+)$/mu.exec(text ?? '')?.groups?.channel,
            ),
        ).toStrictEqual(['release', 'next']);
        expect(
            [app, dev].map((text) => [
                /words\.ts (?<channel>\S+)\)/u.exec(text ?? '')?.groups?.channel,
                [...(text ?? '').matchAll(/CHANNEL=(?<channel>\S+)\)/gu)].map(
                    ({ groups }) => groups?.channel,
                ),
                (text ?? '').includes('--features'),
            ]),
        ).toStrictEqual([
            ['"$channel"', ['"$SPWN_CHANNEL"', '"$SPWN_CHANNEL"', '"$SPWN_CHANNEL"'], false],
            ['next', ['next', 'next'], true],
        ]);
        expect(filesOnDisk(root).read('app/desktop/native/build.rs')).toContain(
            'a release never carries the features of development',
        );
    });

    test("the bundle's names are the channel's, handed by the build, and no file of the app holds them", () => {
        // Given - the configuration of Tauri, read as it is
        const conf: unknown = JSON.parse(
            filesOnDisk(root).read('app/desktop/native/tauri.conf.json') ?? '{}',
        );

        // Then - it names no product, no program and no identifier, which the build hands from the table
        expect(conf).not.toHaveProperty('identifier');
        expect(conf).not.toHaveProperty('productName');
        expect(conf).not.toHaveProperty('mainBinaryName');
    });

    test('every program the Makefile builds is baked as one channel, and a word of no channel is refused first', () => {
        // Given - the Makefile, its lines that build a program, and the check of the word
        const text = filesOnDisk(root).read('Makefile') ?? '';
        const builds = text.split('\n').filter((line) => line.includes('bun build --compile'));
        const lines = text.split('\n');

        // Then - each build bakes the word, next unless named, and each is preceded by the refusal of another word
        expect({
            baked: builds.map((line) => line.includes('$(BAKED)')),
            checked: lines.flatMap((line, at) =>
                line.includes('bun build --compile')
                    ? [
                          (lines[at - 1] ?? '').includes('$(CHANNELED)') ||
                              (lines[at - 2] ?? '').includes('$(CHANNELED)'),
                      ]
                    : [],
            ),
            defaults: /^CHANNEL \?= next$/mu.test(text),
            word: /^BAKED = --define 'SPWN_CHANNEL="\$\(CHANNEL\)"'$/mu.test(text),
        }).toStrictEqual({
            baked: builds.map(() => true),
            checked: builds.map(() => true),
            defaults: true,
            word: true,
        });
        expect(builds.length).toBeGreaterThan(1);
    });

    test("the leaf the rules judge the sources under is next's, a folder name that is not the program's", () => {
        // Given - the table, and a table whose next has no folder name, or the program's
        const said = [
            leafOf(channels, 'spwn'),
            leafOf({ next: { leaf: 'Spwn Next' } }, 'spwn'),
            leafOf({ next: { leaf: 'spwn' } }, 'spwn'),
        ];

        // Then - the table's is sound, and each other is refused
        expect(said.map((one) => one.length)).toStrictEqual([0, 1, 1]);
        expect(filesOnDisk(root).read('product.yaml')).not.toMatch(/^leaf:/mu);
    });

    test('a release is built only once no file is owed, and a word of the environment is never the channel', () => {
        // Given - a list that owes one file, an empty one, and the check of the word run as make runs it
        const folder = mkdtempSync(join(tmpdir(), 'channels-'));
        const [owing, empty] = [join(folder, 'owing.txt'), join(folder, 'empty.txt')];
        writeFileSync(owing, 'core/x/x.ts SPACES-9\n');
        writeFileSync(empty, '');
        const run = (
            words: readonly string[],
            env: Readonly<Record<string, string>> = {},
        ): readonly [number, string] => {
            const ran = Bun.spawnSync(
                ['make', '--no-print-directory', '-s', 'channeled', ...words],
                { cwd: root, env: { HOME: folder, PATH: '/usr/bin:/bin', ...env } },
            );
            const stderr = ran.stderr.toString();
            return [ran.exitCode, stderr.includes('refused: ') ? 'refused' : stderr];
        };

        // When - each channel is checked against each list, and a channel is exported instead of named
        const said = {
            exported: run([], { CHANNEL: 'release' }),
            nextOwing: run(['CHANNEL=next', `OWED=${owing}`]),
            releaseEmpty: run(['CHANNEL=release', `OWED=${empty}`]),
            releaseOwing: run(['CHANNEL=release', `OWED=${owing}`]),
            releaseTree: run(['CHANNEL=release']),
        };
        rmSync(folder, { force: true, recursive: true });

        // Then - only the release with a file owed, and the exported word, are refused
        expect(said).toStrictEqual({
            exported: [2, 'refused'],
            nextOwing: [0, ''],
            releaseEmpty: [0, ''],
            releaseOwing: [2, 'refused'],
            releaseTree: [0, ''],
        });
    });

    test('no file names a channel outside the table but the files owed to the lot that draws them from it', () => {
        // Given - the tree as it is

        // Then - nothing is refused
        expect(unbaked(filesOnDisk(root))).toStrictEqual([]);
    });

    test.each([
        [
            'a product file that names an id',
            { 'core/x/x.ts': "export const service = 'sh.spwn.app';\n" },
            ['core/x/x.ts: names a channel'],
        ],
        [
            "a product file that names the release's folder",
            { 'core/x/x.ts': "export const state = '.local/state/spwn';\n" },
            ['core/x/x.ts: names a channel'],
        ],
        [
            'a native file that names a leaf',
            { 'app/x/src/x.rs': 'const LEAF: &str = "spwn-next";\n' },
            ['app/x/src/x.rs: names a channel'],
        ],
        [
            'a page that names the app of next',
            { 'app/x/x.ts': "export const said = 'Spwn Next did not answer';\n" },
            ['app/x/x.ts: names a channel'],
        ],
        [
            'a file that names the identifier retired',
            { 'app/x/x.json': `{ "identifier": "${retired}" }\n` },
            ['app/x/x.json: names a channel'],
        ],
        [
            'a Makefile that names an app',
            { Makefile: 'APP := bundle/macos/Spwn Next.app\n' },
            ['Makefile: names a channel'],
        ],
        [
            'a property list that names an id',
            { 'app/x/Info.plist': '<string>sh.spwn.app</string>\n' },
            ['app/x/Info.plist: names a channel'],
        ],
        [
            'a manifest of a crate named as a leaf',
            { 'app/x/Cargo.toml': '[package]\nname = "spwn-next"\n' },
            ['app/x/Cargo.toml: names a channel'],
        ],
        [
            'a page whose title is an app',
            { 'app/x/index.html': '<title>Spwn Next</title>\n' },
            ['app/x/index.html: names a channel'],
        ],
        [
            "the product's declaration that names a leaf",
            { 'product.yaml': 'leaf: spwn-next\n' },
            ['product.yaml: names a channel'],
        ],
        [
            'a script that builds a bundle, among the proofs',
            { 'app/x/specs/bench/build-x.sh': 'name="Spwn Next"\n' },
            ['app/x/specs/bench/build-x.sh: names a channel'],
        ],
        [
            'a listed file that names none any more',
            { 'core/x/x.ts': "export const x = 'spwn';\n", [owedFile]: 'core/x/x.ts SPACES-2\n' },
            [`${owedFile}: core/x/x.ts names no channel any more`],
        ],
        [
            'a line that names no lot',
            {
                'core/x/x.ts': "export const x = 'sh.spwn.next';\n",
                [owedFile]: 'core/x/x.ts later\n',
            },
            [`${owedFile}:1: \`core/x/x.ts later\` is no`],
        ],
        [
            'a file listed twice',
            {
                'core/x/x.ts': "export const x = 'sh.spwn.next';\n",
                [owedFile]: 'core/x/x.ts SPACES-2\ncore/x/x.ts SPACES-2\n',
            },
            [`${owedFile}:2: core/x/x.ts is listed twice`],
        ],
    ] as const)('the rule bites: %s', (_case, given, says) => {
        // Given - a tree holding that file
        const said = unbaked(fixture(given));

        // Then - each refusal opens as the case says
        expect(said.map((one, at) => one.startsWith(says[at] ?? '\u0000'))).toStrictEqual(
            says.map(() => true),
        );
        expect(said).toHaveLength(says.length);
    });

    test("the rule leaves alone the table, a proof, the release's leaf as the product's word, and a folder that only begins as a leaf", () => {
        // Given - files that name what they may
        const said = unbaked(
            fixture({
                [table]: "export const next = { id: 'sh.spwn.next', leaf: 'spwn-next' };\n",
                'core/x/__tests__/x.test.ts': "const state = '.local/state/spwn-next';\n",
                'app/x/specs/x.ts': "const app = 'Spwn Next';\n",
                'core/x/x.ts':
                    "import { x } from '@spwn/core';\nexport const said = 'Spwn is not open';\nexport const other = '.local/state/spwnish';\n",
            }),
        );

        // Then - nothing is refused
        expect(said).toStrictEqual([]);
    });
});
