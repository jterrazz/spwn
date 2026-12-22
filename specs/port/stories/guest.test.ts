import {
    copyFileSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

import { OWN_TART } from '../../../app/cli/specs/__setup__/stories.global-setup.ts';
import { background } from '../../../core/kernel/confirmation/context.ts';
import {
    beside,
    inGuest,
} from '../../../core/machine/machine/internal/infrastructure/here/local.ts';

const root = resolve(import.meta.dir, '../../..');
const fixtures = [
    'accounts/sessions',
    'automations/absent',
    'automations/agents',
    'ports/asleep',
    'ports/full',
    'ports/missing',
    'ports/offline',
    'ports/retained',
    'ports/signed-out',
    'storage/changed',
    'storage/occupied',
    'storage/relative',
];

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
    const stories = join(root, `extensions/${owner}/specs/stories`);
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
                return { exit: ran.exitCode, output: ran.stdout.toString() };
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

describe('guest', () => {
    test('every story with guest replies runs on Linux alone', () => {
        // Given - each fixture of the tree that answers for a guest, and the stories that may use it
        const files = [
            'app/cli',
            ...readdirSync(join(root, 'extensions')).map((one) => `extensions/${one}`),
        ]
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
        const listed = readFileSync(join(root, 'specs/port/stories-passing.txt'), 'utf8').split(
            '\n',
        );
        const exposed = files
            .filter((path) => path.endsWith('.spec.yaml') && !path.endsWith('-linux.spec.yaml'))
            .filter((path) => {
                const text = readFileSync(join(root, path), 'utf8');
                return owned.some(
                    (story) =>
                        dirname(story) === dirname(path) &&
                        text.includes(`/__fixtures__/${basename(story)}/`),
                );
            });

        // Then - each is listed under the platform suffix, and no other story uses its fixture
        expect(owned.toSorted()).toStrictEqual(
            fixtures.map((one) => `extensions/${one.replace('/', '/specs/stories/')}`).toSorted(),
        );
        expect(owned.filter((story) => !listed.includes(`${story}-linux.spec.yaml`))).toStrictEqual(
            [],
        );
        expect(exposed).toStrictEqual([]);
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
