import { settled } from '@spwn/test/double';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { withDocuments } from '../../../../../extension/filed.ts';
import type { Prepared } from '../../../../../extension/key.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { packaged } from '../../../internal/domain/providers/pkg.ts';
import { inWorld, planOf } from '../__setup__/store.ts';

const context = background();

// value: the installer package the store's Homebrew is installed from, and the sum it pins.
const url = 'https://github.com/Homebrew/brew/releases/download/7.0.21/Homebrew.pkg';
const sum = 'e202a560faad3b2e81c734789dccdfd7bd60f511eff15861d9e9c4464cce773b';

// value: a formula of Homebrew.
const formula = "kind: plugin\nsummary: 'A formula.'\napp:\n    from:\n        brew: tool\n";

// value: a Mac of the world with no Homebrew, beside the store, holding the formula.
function bare(): ReturnType<typeof inWorld> {
    return inWorld('bare macos', { beside: new Map([['@fleet/tool', formula]]), store: true });
}

function doesOf(answered: string): readonly string[] {
    return [...answered.matchAll(/"does":"(?<does>[^"]*)"/gu)].map((one) => one.groups?.does ?? '');
}

function digestOf(answered: string): string {
    return /"digest":"(?<digest>[^"]*)"/u.exec(answered)?.groups?.digest ?? '';
}

// value: the step of the store's Homebrew, as a plan shows it.
const brewing = `install the package ${url}, of sum sha256:${sum}, with macOS's installer for @spwn/homebrew`;

describe('pkg', () => {
    afterEach(settled);

    // invariant: a Mac whose plan needs a formula and that has no Homebrew installs Homebrew by the same plan, from its
    // installer package pinned by sum, as ONE admin step named in the plan before anything runs (ADR-027), then the
    // formula, checked once Homebrew is installed. macOS's installer, which every Mac holds, is never looked for.
    test('a formula on a Mac with no Homebrew plans the installer package of Homebrew first, as an admin step', async () => {
        // Given - a Mac of the world with no Homebrew
        const mac = bare();
        const key = (mac.part.keys ?? []).find((one) => one.name === 'plugins');

        // When - the key `plugins` of a file that names the formula is planned
        const prepared: Prepared | undefined = await key?.prepare?.(
            withDocuments(context, new Map(), new Map()),
            mac,
            '["@fleet/tool"]',
            [],
        );

        // Then - Homebrew's package first, as root, by its address and sum; then the formula, as the user
        expect(
            (prepared?.steps ?? []).map((step) => [step.does(), step.root(), step.run().slice(3)]),
        ).toStrictEqual([
            [brewing, true, ['sh', url, sum]],
            [
                'install the formula tool for @fleet/tool, checked once Homebrew is installed',
                false,
                ['brew', 'install', '--formula', 'tool'],
            ],
        ]);
        expect(mac.ran.filter((line) => line === 'true')).toStrictEqual([]);
    });

    // invariant: the install runs the package's step through root as the plan authorized it, and only bytes of the sum
    // the plugin pins are installed: a package served with another sum stops the step, Homebrew is not installed and
    // nothing after it runs.
    test.each([
        ['served as its sum pins, installs Homebrew then the formula', sum, [0, true, true]],
        [
            'served with another sum, stops before anything is installed',
            '0'.repeat(64),
            [1, false, false],
        ],
    ] as const)('the package of Homebrew %s', async (_does, served, told) => {
        // Given - a Mac of the world with no Homebrew, whose network serves Homebrew's package at that sum
        const mac = bare();
        mac.packages.set(url, served);

        // When - the formula is planned, then installed under the plan's digest
        const [, plan] = await planOf(mac, '@fleet/tool');
        const [exit] = await mac.command(
            'plugins',
            'install',
            '--on',
            'dev',
            '@fleet/tool',
            '--seen',
            digestOf(plan),
            '--confirm',
            '@fleet/tool',
        );

        // Then - installed whole, or nothing after the package's step
        expect(doesOf(plan)[0]).toBe(brewing);
        expect([
            exit === 0 ? 0 : 1,
            mac.held.has('brew'),
            mac.held.has('formula:tool'),
        ]).toStrictEqual([...told]);
    });

    // invariant: the admin step's own words hold the package to its sum before `installer` runs: bytes of another sum
    // are never handed to it, and the folder they were fetched into is removed either way. Proved by running the words
    // themselves, every program they name from the root swapped for a stand-in in a folder of the test's own.
    test.each([
        ['the sum it pins', true, 0],
        ['another sum', false, 1],
    ] as const)('the step of a package whose bytes have %s', (_does, matches, exit) => {
        // Given - a folder of the test's own, a package, stand-ins for curl, shasum and installer
        const folder = mkdtempSync(join(tmpdir(), 'spwn-pkg-'));
        try {
            const bytes = 'the bytes of a package\n';
            const source = join(folder, 'served.pkg');
            writeFileSync(source, bytes);
            const pinned = matches
                ? createHash('sha256').update(bytes).digest('hex')
                : '1'.repeat(64);
            const stand = (name: string, body: string): string => {
                const path = join(folder, name);
                writeFileSync(path, `#!/bin/sh\n${body}\n`);
                chmodSync(path, 0o755);
                return path;
            };
            const curl = stand('curl', `cp "${source}" "$5"`);
            const shasum = stand('shasum', 'sha256sum "$3"');
            const installer = stand('installer', `touch "${join(folder, 'installed')}"`);
            const words = packaged('@fleet/app', {
                sha256: pinned,
                url: 'https://get.example/app.pkg',
            })
                .run()[2]
                ?.replace('/usr/bin/curl', curl)
                .replace('/usr/bin/shasum', shasum)
                .replace('/usr/sbin/installer', installer)
                .replaceAll('/usr/bin/mktemp', 'mktemp')
                .replaceAll('/bin/rm', 'rm');

            // When - the step's words run, handed the address and the sum as its own words
            const ran = spawnSync(
                '/bin/sh',
                ['-c', words ?? '', 'sh', 'https://get.example/app.pkg', pinned],
                { env: { PATH: '/usr/bin:/bin', TMPDIR: folder } },
            );

            // Then - installed only when the sum holds
            expect([ran.status, existsSync(join(folder, 'installed'))]).toStrictEqual([
                exit,
                matches,
            ]);
        } finally {
            rmSync(folder, { force: true, recursive: true });
        }
    });

    // invariant: an app an installer package installs is seen by its `present:` where it says, so a Mac where it is
    // seen plans no package step and runs no root `installer` again, while one where it is not plans it; a package
    // with no `present:` is refused before anything is read of the machine, as drift could never see it installed.
    test.each([
        ['is seen plans no package step', '    present: {paths: [/Applications/App.app]}\n', true, [0, []]],
        [
            'is not seen plans its package step',
            '    present: {paths: [/Applications/App.app]}\n',
            false,
            [0, ['install the package https://get.example/app.pkg, of sum sha256:' + sum + ", with macOS's installer for @fleet/app"]],
        ],
        [
            'says no presence is refused',
            '',
            true,
            [2, []],
        ],
    ] as const)('a Mac where an app of a package %s', async (_does, presence, seen, told) => {
        // Given - a Mac of the world, holding the app's folder or not, and a plugin that installs it by a package
        const mac = inWorld('macos', {
            beside: new Map([
                [
                    '@fleet/app',
                    `kind: plugin\nsummary: 'An app.'\napp:\n${presence}    from:\n        pkg:\n            url: 'https://get.example/app.pkg'\n            sha256: '${sum}'\n`,
                ],
            ]),
            store: false,
        });
        if (seen) {
            mac.held.add('path:/Applications/App.app');
        }

        // When - it is planned
        const [exit, plan, refused] = await planOf(mac, '@fleet/app');

        // Then - its step or none; refused when it says no presence, by the sentence of the rule
        expect([exit, doesOf(plan)]).toStrictEqual([...told]);
        expect(refused.includes('says no `present`')).toBe(presence === '');
    });

    // invariant: an installer package is fetched over plain https alone and pinned by a SHA-256 sum: another address or
    // a sum of another form refuses the plugin before anything is read of the machine.
    test.each([
        ['an address of http', 'http://get.example/app.pkg', sum, 'is no plain address of https'],
        [
            'an address with a password',
            'https://me:pw@get.example/app.pkg',
            sum,
            'is no plain address of https',
        ],
        [
            'a sum in upper case',
            'https://get.example/app.pkg',
            sum.toUpperCase(),
            'is no SHA-256 sum',
        ],
        ['a short sum', 'https://get.example/app.pkg', 'abc', 'is no SHA-256 sum'],
    ])('a package with %s is refused', async (_does, address, pin, says) => {
        // Given - a Mac of the world, and a plugin that installs a package so
        const mac = inWorld('macos', {
            beside: new Map([
                [
                    '@fleet/app',
                    `kind: plugin\nsummary: 'An app.'\napp:\n    present: {paths: [/Applications/App.app]}\n    from:\n        pkg:\n            url: '${address}'\n            sha256: '${pin}'\n`,
                ],
            ]),
            store: false,
        });

        // When - it is planned
        const [exit, , refused] = await planOf(mac, '@fleet/app');

        // Then - refused as unfit, by its sentence
        expect([
            exit,
            refused.startsWith('plugins.unfit: @fleet/app: '),
            refused.includes(says),
        ]).toStrictEqual([2, true, true]);
    });
});
