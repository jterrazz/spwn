import { settled } from '@spwn/test/double';

import { strict } from '../../../../../extension/strict.ts';
import { recordedAs } from '../../../__tests__/plugin/recorded.ts';
import { library, node, record, tool, world } from '../../../__tests__/plugin/standing/standing.ts';
import { shown } from '../../../contract/documents.ts';

describe('newest', () => {
    afterEach(settled);

    // invariant: a person who asks for one plugin reads the version Spwn installed, and the newer one its manager names.
    test('a plugin shown says the version it was installed at, and the newest only when it is another', async () => {
        // Given - an Ubuntu whose record holds the tool at 0.9, then at 1.0, apt naming 1.0
        const { dev, shelf } = world({ plugins: '["@fleet/tool"]' });
        dev.held.add('apt:tool');
        const told: unknown[] = [];

        // When - it is shown
        for (const version of ['0.9', '1.0']) {
            shelf.lay(
                '@fleet/tool on dev',
                record('apt', tool, { versions: [{ name: 'tool', version }] }),
            );
            const [, answer] = await dev.command('plugins', 'show', '--on', 'dev', '@fleet/tool');
            const { newest, versions } = strict(answer, shown);
            told.push([versions, newest]);
        }

        // Then - each says its version, and the older one the newest too
        expect(told).toStrictEqual([
            [[{ name: 'tool', version: '0.9' }], '1.0'],
            [[{ name: 'tool', version: '1.0' }], undefined],
        ]);
    });

    // invariant: an app recorded at a version its manager no longer names is behind: the standing carries the version
    // the manager names now (`latest`), read from the lists the machine already holds, never refreshed, and the
    // overview says it outdated.
    test('an app recorded at an older version than its manager names now is behind, read from the lists already there', async () => {
        // Given - an Ubuntu whose file names the tool, recorded by apt at 0.9, apt naming 1.0
        const { dev, read, shelf } = world({ plugins: '["@fleet/tool"]' });
        dev.held.add('uv');
        dev.held.add('apt:tool');
        shelf.lay(
            '@fleet/tool on dev',
            record('apt', tool, { versions: [{ name: 'tool', version: '0.9' }] }),
        );

        // When - its apps are read
        const standings = await read();

        // Then - kept at 0.9, latest 1.0, and apt's lists never refreshed
        expect(standings).toStrictEqual([
            {
                kept: { manager: 'apt', pkg: 'tool', version: '0.9' },
                latest: '1.0',
                left: 'no receipt, so Spwn does not know who installed it',
                named: true,
                plugin: '@fleet/tool',
            },
        ]);
        expect(dev.ran.some((line) => line.includes('update'))).toBe(false);
    });

    // invariant: an app an update would leave says so before any update is offered, by the rule the update keeps.
    test('an app behind says why an update would leave it once its copy was changed by hand, and nothing before', async () => {
        // Given - the tool recorded by apt at 0.9 with the receipt of its copy, apt naming 1.0
        const { dev, read, shelf } = world({ plugins: '["@fleet/tool"]' });
        dev.held.add('apt:tool');
        const held = { names: ['tool'], on: dev, version: '0.9', way: 'apt' };
        shelf.lay('@fleet/tool on dev', recordedAs('@fleet/tool', tool, held));

        // When - its apps are read, then read again once somebody installed that package by hand
        const [ours] = await read();
        dev.held.delete('apt:tool');
        dev.held.add('apt:tool');
        const [changed] = await read();

        // Then - the first is only behind, the second is left as it is
        expect([ours?.latest, ours?.left]).toStrictEqual(['1.0', undefined]);
        expect([changed?.latest, changed?.left]).toStrictEqual([
            '1.0',
            'the installed copy changed',
        ]);
    });

    // invariant: the newest versions of the recorded apps are read in one read per manager, never one per app; a read
    // that fails whole, as one of a name apt no longer holds does, is asked again name by name, so every other app
    // still says how far behind it is.
    test('the apps a manager holds are read in one read of them all, and name by name once that read fails', async () => {
        // Given - an Ubuntu whose file names the tool and Node, both recorded by apt at 0.9, apt naming 1.0 and 1.1
        const reads: (readonly string[])[] = [];
        const listed: (readonly (string | undefined)[])[][] = [];
        for (const gone of [false, true]) {
            const { dev, read, shelf } = world({ plugins: '["@fleet/tool","@fleet/node"]' });
            dev.held.add('apt:tool');
            dev.held.add('apt:nodejs');
            dev.archive.set('nodejs', '1.1');
            if (gone) {
                dev.unknown.add('tool');
                dev.fails.add('apt-cache show --no-all-versions tool');
            }
            shelf.lay(
                '@fleet/tool on dev',
                record('apt', tool, { versions: [{ name: 'tool', version: '0.9' }] }),
            );
            shelf.lay(
                '@fleet/node on dev',
                record('apt', node, {
                    added: ['nodejs'],
                    names: ['nodejs'],
                    plugin: '@fleet/node',
                    versions: [{ name: 'nodejs', version: '0.9' }],
                }),
            );

            // When - its apps are read
            const apps = await read();
            listed.push(apps.map((one) => [one.plugin, one.latest]));
            reads.push(dev.ran.filter((line) => line.startsWith('apt-cache')));
        }

        // Then - one read of both names; once it fails, each name alone, and Node still says 1.1
        expect(listed).toStrictEqual([
            [
                ['@fleet/tool', '1.0'],
                ['@fleet/node', '1.1'],
            ],
            [
                ['@fleet/tool', undefined],
                ['@fleet/node', '1.1'],
            ],
        ]);
        expect(reads).toStrictEqual([
            ['apt-cache show --no-all-versions nodejs tool'],
            [
                'apt-cache show --no-all-versions nodejs tool',
                'apt-cache show --no-all-versions nodejs',
                'apt-cache show --no-all-versions tool',
            ],
        ]);
    });

    // invariant: Homebrew's formulae and casks are each read in one `brew info` of every name, its JSON read by the full
    // name and the stable version of a formula and the full token and the version of a cask; a read that fails whole,
    // as one of a cask Homebrew no longer holds does, is asked again name by name.
    test('the formulae and the casks a Mac holds are each read in one read of them all, and name by name once that read fails', async () => {
        // Given - a Mac whose file names two formulae and two casks, each recorded below what Homebrew names
        const reads: (readonly string[])[] = [];
        const listed: (readonly (string | undefined)[])[][] = [];
        const laid: readonly (readonly [string, string, string, string])[] = [
            ['@fleet/tool', 'brew', 'tool', '0.9'],
            ['@fleet/kit', 'brew', 'kit', '0.9'],
            ['@fleet/zed', 'cask', 'zed', '1.9'],
            ['@fleet/pad', 'cask', 'pad', '1.9'],
        ];
        for (const gone of [false, true]) {
            const { dev, read, shelf } = world(
                { plugins: '["@fleet/tool","@fleet/kit","@fleet/zed","@fleet/pad"]' },
                'macos',
            );
            if (gone) {
                dev.unknown.add('pad');
                dev.fails.add('brew info --cask --json=v2 pad');
            }
            for (const [plugin, way, name, version] of laid) {
                const text = library.beside.get(plugin) ?? '';
                shelf.lay(
                    `${plugin} on dev`,
                    record(way, text, {
                        added: [name],
                        names: [name],
                        plugin,
                        versions: [{ name, version }],
                    }),
                );
            }

            // When - its apps are read
            const apps = await read();
            listed.push(apps.map((one) => [one.plugin, one.latest]));
            reads.push(dev.ran.filter((line) => line.startsWith('brew info')));
        }

        // Then - one read of each kind; once the casks' read fails, each cask alone, and zed still says 2.0
        expect(listed).toStrictEqual([
            [
                ['@fleet/tool', '1.0'],
                ['@fleet/kit', '1.0'],
                ['@fleet/zed', '2.0'],
                ['@fleet/pad', '2.0'],
            ],
            [
                ['@fleet/tool', '1.0'],
                ['@fleet/kit', '1.0'],
                ['@fleet/zed', '2.0'],
                ['@fleet/pad', undefined],
            ],
        ]);
        expect(reads).toStrictEqual([
            ['brew info --formula --json=v2 kit tool', 'brew info --cask --json=v2 pad zed'],
            [
                'brew info --formula --json=v2 kit tool',
                'brew info --cask --json=v2 pad zed',
                'brew info --cask --json=v2 pad',
                'brew info --cask --json=v2 zed',
            ],
        ]);
    });
});
