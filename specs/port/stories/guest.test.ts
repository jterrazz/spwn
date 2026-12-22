import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
    'ports/full',
    'ports/missing',
    'ports/offline',
    'ports/retained',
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
        close: () => rmSync(home, { recursive: true, force: true }),
        file,
        host,
        run: async (...argv: string[]) => await fleet.run(background(), 'dev', argv),
    };
}

describe('guest', () => {
    test('every story with guest replies runs on Linux alone', () => {
        // Given - each fixture of the tree that answers for a guest, and the stories that may use it
        const laid = [
            ...new Bun.Glob('{app/cli,extensions/*}/specs/stories/**/replies.json').scanSync({
                cwd: root,
                dot: true,
            }),
        ];
        const listed = readFileSync(join(root, 'specs/port/stories-passing.txt'), 'utf8').split(
            '\n',
        );
        const owned = laid.map((path) => {
            const [folder = '', rest = ''] = path.split('/__fixtures__/');
            return `${folder}/${rest.split('/')[0]}`;
        });

        // Then - each is listed under the platform suffix, and no other story names its fixture
        expect(owned.toSorted()).toStrictEqual(
            fixtures.map((one) => `extensions/${one.replace('/', '/specs/stories/')}`).toSorted(),
        );
        for (const story of owned) {
            expect(listed).toContain(`${story}-linux.spec.yaml`);
        }
        const told = new Bun.Glob('{app/cli,extensions/*}/specs/stories/**/!(*-linux).spec.yaml');
        for (const path of told.scanSync({ cwd: root })) {
            const text = readFileSync(join(root, path), 'utf8');
            const used = owned.filter(
                (story) =>
                    dirname(path) === dirname(story) &&
                    text.includes(`/__fixtures__/${basename(story)}/`),
            );
            expect([path, used]).toStrictEqual([path, []]);
        }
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

            // Then - only the exact command has an answer
            expect(await dev.run(...words)).toStrictEqual({
                exit: reply.exit,
                output: reply.output ?? '',
            });
            expect((await dev.run(...words, 'extra')).exit).toBe(64);
            expect((await dev.run(...inGuest(words))).exit).toBe(64);
            expect((await dev.run('/bin/sh', '-c', 'unexpected', ...words)).exit).toBe(64);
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

            // Then - a misspelled removal cannot produce the retained story refusal
            expect((await dev.run(...table)).output).toContain('dev.example:8001');
            expect((await dev.run('tailscale', 'serve', '--https', '8001', 'of')).exit).toBe(64);
            expect(await dev.run(...table)).toStrictEqual({ exit: 0, output: '{}\n' });
            expect(dev.host).toStrictEqual([]);
        } finally {
            dev.close();
        }
    });
});
