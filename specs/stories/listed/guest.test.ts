import {
    copyFileSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    realpathSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

import { OWN_TART } from '../../../apps/cli/specs/__setup__/stories.global-setup.ts';
import { background } from '../../../packages/core/kernel/confirmation/context.ts';
import {
    beside,
    inGuest,
} from '../../../packages/core/machine/machine/internal/infrastructure/here/local.ts';
import { heldFolder } from '../../../packages/test/run/folder.ts';
import { extensionFolders, filesOnDisk } from '../../__setup__/files.ts';

const root = resolve(import.meta.dir, '../../..');
const fixtures = [
    'accounts/expired',
    'accounts/sessions',
    'accounts/sign-out',
    'automations/absent',
    'automations/agents',
    'ports/asleep',
    'ports/declared',
    'ports/full',
    'ports/https',
    'ports/missing',
    'ports/offline',
    'ports/retained',
    'ports/signed-out',
    'ports/unshare',
    'plugins/plans',
    'storage/changed',
    'storage/move-closed',
    'storage/move-refused',
    'storage/move-taken',
    'storage/nearly-full',
    'storage/occupied',
    'storage/plans',
    'storage/relative',
    'storage/unread',
];

// value: the stories a fixture belongs to: those of the command line for the plugins, else its extension's.
function storiesOf(owner: string): string {
    return owner === 'plugins'
        ? 'apps/cli/specs/stories/plugins'
        : `packages/extensions/machines/${owner}/specs/stories`;
}

type Reply = { readonly argv: readonly string[]; readonly exit: number; readonly output?: string };

function replyOf(raw: unknown): raw is Reply {
    return (
        typeof raw === 'object' &&
        raw !== null &&
        'argv' in raw &&
        Array.isArray(raw.argv) &&
        raw.argv.every((word) => typeof word === 'string') &&
        'exit' in raw &&
        typeof raw.exit === 'number' &&
        (!('output' in raw) || typeof raw.output === 'string')
    );
}

function guest(fixture: string) {
    const [owner = '', name = ''] = fixture.split('/');
    const stories = join(root, storiesOf(owner));
    const home = mkdtempSync(join(tmpdir(), 'story-'));
    const dev = join(home, 'vms/dev');
    mkdirSync(dev, { recursive: true });
    writeFileSync(join(dev, 'running'), '');
    const file = join(stories, `__fixtures__/${name}/home/.local/share/spwn-next/vms/replies.json`);
    copyFileSync(file, join(home, 'replies.json'));
    const tart = join(home, 'tart.ts');
    writeFileSync(tart, OWN_TART);
    const host: string[] = [];
    const fleet = beside(
        {
            home: { path: home },
            mac: true,
            system: {
                programs: {
                    run: async (_, command) => {
                        host.push(command.program);
                        throw new Error('unexpected host request');
                    },
                },
            },
        },
        {
            find: async (_, machine) => machine,
            run: async (_, machine, argv) => {
                const ran = Bun.spawnSync([process.execPath, tart, 'exec', machine, ...argv], {
                    env: { TART_HOME: home },
                });
                return { exit: ran.exitCode ?? -1, output: ran.stdout.toString() };
            },
        },
    );
    return {
        close: () => {
            rmSync(home, { recursive: true, force: true });
        },
        file,
        host,
        run: async (...argv: string[]) => await fleet.run(background(), 'dev', argv),
    };
}

// value: the folders a story's `fixture:` names, each by its real path, whichever folder or link it is reached by.
function grounds(at: string, story: string): readonly string[] {
    const document: unknown = Bun.YAML.parse(readFileSync(join(at, story), 'utf8'));
    const named: unknown =
        typeof document === 'object' && document !== null && 'fixture' in document
            ? document.fixture
            : undefined;
    return [named]
        .flat()
        .filter((one) => typeof one === 'string')
        .map((one) => resolve(at, dirname(story), one))
        .filter((one) => existsSync(one))
        .map((one) => realpathSync(one));
}

function within(folder: string, path: string): boolean {
    return path === folder || path.startsWith(`${folder}/`);
}

// invariant: a story meets a guest when a ground it names holds a `replies.json`, or lies in the fixture of one: by any
// path, from any folder and any extension.
// value: the stories among the files given that meet a guest and may run elsewhere than on Linux.
function exposed(at: string, files: readonly string[]): readonly string[] {
    const guests = files
        .filter((path) => basename(path) === 'replies.json')
        .map((path) => realpathSync(join(at, path)));
    return files
        .filter((path) => path.endsWith('.spec.yaml') && !path.endsWith('-linux.spec.yaml'))
        .filter((path) =>
            grounds(at, path).some((ground) =>
                guests.some(
                    (one) =>
                        within(ground, one) ||
                        within(
                            one.replace(/(?<own>\/__fixtures__\/[^/]+)\/.*$/u, '$<own>'),
                            ground,
                        ),
                ),
            ),
        );
}

const borrowed: string[] = [];

afterAll(() => {
    for (const at of borrowed) {
        rmSync(at, { force: true, recursive: true });
    }
});

describe('guest', () => {
    test('a story that borrows a guest fixture by any path is seen', () => {
        // Given - the guest fixture of one story, and stories that name it from every place, one of them -linux, and one with its own ground
        const at = heldFolder('stories');
        borrowed.push(at);
        const ports = 'packages/extensions/machines/ports/specs/stories';
        const replies = `${ports}/__fixtures__/full/home/vms/replies.json`;
        const stories = {
            [`${ports}/beside.spec.yaml`]: './__fixtures__/full/',
            [`${ports}/deep/below.spec.yaml`]: '../__fixtures__/full/',
            [`${ports}/full-linux.spec.yaml`]: './__fixtures__/full/',
            [`${ports}/own.spec.yaml`]: './__fixtures__/fuller/',
            'packages/extensions/machines/storage/specs/stories/away.spec.yaml':
                '../../../ports/specs/stories/__fixtures__/full/',
            'packages/extensions/machines/storage/specs/stories/linked.spec.yaml':
                './__fixtures__/mine/',
            'packages/extensions/machines/storage/specs/stories/listed.spec.yaml':
                '[./none/, ../../../ports/specs/stories/__fixtures__/full/home/]',
        };
        const put = (path: string, text: string): void => {
            mkdirSync(join(at, dirname(path)), { recursive: true });
            writeFileSync(join(at, path), text);
        };
        put(replies, '[]');
        put(`${ports}/__fixtures__/fuller/note`, '');
        for (const [path, fixture] of Object.entries(stories)) {
            put(path, `description: one\nfixture: ${fixture}\n`);
        }
        const mine = join(at, 'packages/extensions/machines/storage/specs/stories/__fixtures__');
        mkdirSync(mine);
        symlinkSync(join(at, `${ports}/__fixtures__/full`), join(mine, 'mine'));

        // Then - all are named but the two that need no suffix
        expect(exposed(at, [replies, ...Object.keys(stories)]).toSorted()).toStrictEqual(
            Object.keys(stories)
                .filter((one) => !/(?:full-linux|own)\.spec/u.test(one))
                .toSorted(),
        );
    });

    test('every story with guest replies runs on Linux alone', () => {
        // Given - each fixture of the tree that answers for a guest, and the stories that may use it
        const files = ['apps/cli', ...extensionFolders(filesOnDisk(root))]
            .map((owner) => `${owner}/specs/stories`)
            .filter((folder) => existsSync(join(root, folder)))
            .flatMap((folder) =>
                readdirSync(join(root, folder), { encoding: 'utf8', recursive: true }).map(
                    (path) => `${folder}/${path}`,
                ),
            );
        const owned = files
            .filter((path) => basename(path) === 'replies.json')
            .map((path) => path.replace(/\/__fixtures__\/(?<name>[^/]+)\/.*$/u, '/$<name>'));
        const listed = readFileSync(join(root, 'specs/stories/passing.txt'), 'utf8').split('\n');

        // Then - each is listed under the platform suffix, and no story without it reaches a guest
        expect(owned.toSorted()).toStrictEqual(
            fixtures
                .map((one) => {
                    const [owner = '', name = ''] = one.split('/');
                    return `${storiesOf(owner)}/${name}`;
                })
                .toSorted(),
        );
        expect(owned.filter((story) => !listed.includes(`${story}-linux.spec.yaml`))).toStrictEqual(
            [],
        );
        expect(exposed(root, files)).toStrictEqual([]);
    });

    test.each(fixtures)('%s answers a Mac guest without running the request', async (fixture) => {
        // Given - the first request, including the inner shell of a door
        const dev = guest(fixture);
        try {
            const replies: unknown = JSON.parse(readFileSync(dev.file, 'utf8'));
            const reply: unknown = Array.isArray(replies) ? replies[0] : undefined;
            if (!replyOf(reply)) {
                throw new Error(`missing first reply in ${dev.file}`);
            }
            const words = [...reply.argv];
            if (words[0] === '/bin/sh') {
                words[2] = `first line\n${words[2]}\nlast line`;
            }

            const answered = await dev.run(...words);
            const refused = [
                await dev.run(...words, 'extra'),
                await dev.run(...inGuest(words)),
                await dev.run('/bin/sh', '-c', 'unexpected', ...words),
            ];

            // Then - only the exact command has an answer
            expect(answered).toStrictEqual({ exit: reply.exit, output: reply.output ?? '' });
            expect(refused.map(({ exit }) => exit)).toStrictEqual([64, 64, 64]);
            expect(dev.host).toStrictEqual([]);
        } finally {
            dev.close();
        }
    });

    test('a second table read without the exact off request shows no remaining entry', async () => {
        // Given - a share that the guest can withdraw only on the matching request
        const dev = guest('ports/retained');
        const table = ['tailscale', 'serve', 'status', '--json'];
        try {
            await dev.run('tailscale', 'serve', '--bg', '--https', '8001', 'http://127.0.0.1:8001');

            const shared = await dev.run(...table);
            const misspelled = await dev.run('tailscale', 'serve', '--https', '8001', 'of');
            const after = await dev.run(...table);

            // Then - a misspelled removal cannot produce the retained story refusal
            expect(shared.output).toContain('dev.example:8001');
            expect(misspelled.exit).toBe(64);
            expect(after).toStrictEqual({ exit: 0, output: '{}\n' });
            expect(dev.host).toStrictEqual([]);
        } finally {
            dev.close();
        }
    });
});
