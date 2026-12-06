import { join } from 'node:path';

import { channels } from '../../../core/kernel/configuration/channels.ts';
import type { Channel } from '../../../core/kernel/configuration/channels.ts';
import { data, placeOf, preferences, state } from '../../../core/kernel/configuration/place.ts';
import { programPath } from '../../../core/machine/machine/internal/domain/program.ts';
import { Block } from '../../../core/plugin/block.ts';
import { filesOf, filesOnDisk } from '../../__setup__/files.ts';
import { installer, owedFile, retired, table, unbaked } from '../__setup__/channels.ts';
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

    test("the installer writes one channel's words, as the table names them", () => {
        // Given - the installer, fetched alone
        const text = filesOnDisk(root).read(installer) ?? '';
        const program = /^program=(?<program>\S+)$/mu.exec(text)?.groups?.program;
        const app = /^app="(?<app>[^"]+)\.app"$/mu.exec(text)?.groups?.app;

        // Then - its command and its app are one channel's
        expect(
            all.filter((one) => channels[one].leaf === program && channels[one].app === app),
        ).toHaveLength(1);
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
