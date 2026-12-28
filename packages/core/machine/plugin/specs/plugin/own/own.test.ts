import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import type { InstalledIf } from '../../../../../plugin/manifest.ts';
import {
    claude,
    codex,
    local,
    owner,
    ran,
    roots,
    shell,
    skill,
    world,
} from '../../../__tests__/plugin/shell.ts';
import { inWorld } from '../../../__tests__/plugin/store.ts';
import { homeOf } from '../../../internal/application/agentry.ts';
import { refreshing } from '../../../internal/application/archive.ts';
import { fetched } from '../../../internal/application/fetching.ts';
import { signProbes } from '../../../internal/application/held.ts';
import { blocksServer, entersServer, placesSkill } from '../../../internal/domain/agented.ts';
import { ownPath } from '../../../internal/domain/pathed.ts';
import { apt } from '../../../internal/domain/providers/apt.ts';
import { simulation } from '../../../internal/domain/simulation.ts';
import { inC, saidInC } from '../../../internal/domain/spoken.ts';
import { installs } from '../../../internal/domain/steps.ts';

const shadowed =
    'awk cat cp curl cut dirname du env git grep jq mkdir mktemp mv readlink rm sleep tar test touch uname';

// value: a home whose own folder of programs, first on its PATH, holds one of the name of each program Spwn runs, which
// says it ran and fails; and a machine whose commands find that folder first.
function shadowing() {
    const at = world();
    const bin = join(at.home, 'bin');
    mkdirSync(bin);
    for (const name of shadowed.split(' ')) {
        writeFileSync(join(bin, name), `#!/bin/sh\necho ${name} >> "$HOME/theirs"\nexit 9\n`);
        chmodSync(join(bin, name), 0o755);
    }
    const path = `${bin}:/usr/bin:/bin`;
    return { ...at, machine: shell(at.home, path), path };
}

// invariant: a step or a read of Spwn's own never runs a program a person keeps first on their PATH.
describe('own', () => {
    afterEach(() => {
        for (const root of roots.splice(0)) {
            rmSync(root, { force: true, recursive: true });
        }
    });

    test('the scripts Spwn writes run the programs of the system, never those a person put before them', async () => {
        // Given - a person's own git, jq, awk and more, first on the PATH
        const { commit, home, machine, path, url } = shadowing();
        const now = { command: 'npx' };
        const { from, skill: lore } = skill('lore', commit);
        const steps = [
            local(placesSkill(owner, claude, lore, from), url),
            entersServer(owner, claude, 'lore', { before: null, now }),
            blocksServer('@fleet/lore', codex, 'lore', '# spwn plugin @fleet/lore'),
        ];

        // When - a skill is placed, a server is written in JSON and in TOML, and the home is read
        const exits = steps.map((step) => ran(home, step, path));
        const read = await homeOf(background(), machine, ['.claude.json']);

        // Then - each ended well, and nothing of the person's ran
        expect(exits).toStrictEqual([0, 0, 0]);
        expect([read.git, read.jq, read.at.get('.claude.json')?.kind]).toStrictEqual([
            true,
            true,
            'file',
        ]);
        expect(existsSync(join(home, 'theirs'))).toBe(false);
    });

    test('the script of a plugin is read by the system, and finds the programs of the person', () => {
        // Given - a person's own cat, first on the PATH, and a script that says which one it finds
        const { home, path } = shadowing();
        const run = 'command -v cat > "$HOME/found"';
        const method = { manager: 'script', names: [], script: { run } } as const;
        const none = { body: '', held: new Map(), source: 'sha256:0' };

        // When - the step that runs it is run
        const exits = installs('tool', {}, method, none).map((step) => ran(home, step, path));

        // Then - it ran whole on the person's PATH, and nothing of theirs was run to read it
        expect(exits).toStrictEqual([0]);
        expect(readFileSync(join(home, 'found'), 'utf8')).toBe(`${join(home, 'bin', 'cat')}\n`);
        expect(existsSync(join(home, 'theirs'))).toBe(false);
    });

    // invariant: whether a command is there is a question about the person's PATH, and stays one.
    test.each<[InstalledIf, number]>([
        [{ path: ['/bin/sh'] }, 0],
        [{ path: ['/no/such/path'] }, 1],
        [{ command: 'theirs-alone' }, 0],
    ])(
        'the probe of %j runs no program of the person, and sees their commands',
        async (sign, exit) => {
            // Given - a command only the person's own folder holds, and their own `test`
            const { home, machine } = shadowing();
            writeFileSync(join(home, 'bin', 'theirs-alone'), '#!/bin/sh\n');
            chmodSync(join(home, 'bin', 'theirs-alone'), 0o755);

            // When - the probe runs
            const probed = await machine.run(background(), ...(signProbes(sign)[0] ?? []));

            // Then - it answers, and nothing of the person's ran
            expect(probed.exit).toBe(exit);
            expect(existsSync(join(home, 'theirs'))).toBe(false);
        },
    );

    test.each<[string, readonly number[], string]>([
        ['a byte of another encoding', [0x23, 0x20, 0xe9, 0x0a, 0x3a], 'fetched'],
        ['the letter U+FFFD, written as itself', [0x23, 0xef, 0xbf, 0xbd, 0x0a, 0x3a], 'fetched'],
        ['a NUL byte', [0x3a, 0x00, 0x3a], 'holds a NUL byte'],
    ])(
        'a script that holds %s is refused only when no command can carry it',
        async (_, bytes, end) => {
            // Given - a machine whose curl reads that body
            const dev = inWorld('linux', { beside: new Map(), store: false });
            const body = new TextDecoder().decode(Uint8Array.from(bytes));
            Object.defineProperty(dev, 'runGiven', {
                value: async () => await Promise.resolve({ errors: '', exit: 0, output: body }),
            });

            // When - it is fetched
            let ended = 'fetched';
            try {
                await fetched(background(), dev, 'tool', 'https://tools.example/install.sh');
            } catch (error) {
                ended = String(error);
            }

            // Then - it is handed on, or refused with why
            expect(ended).toContain(end);
        },
    );

    test('a fetch, a read of a manager and the read of apt name their programs', async () => {
        // Given - a machine that keeps the words it is handed
        const dev = inWorld('linux', { beside: new Map(), store: false });
        const { run } = dev;
        const asked: string[] = [];
        Object.defineProperty(dev, 'run', {
            value: async (...given: Parameters<typeof run>) => {
                asked.push(given[1] ?? '');
                return await run(...given);
            },
        });
        await fetched(background(), dev, 'tool', 'https://tools.example/install.sh');
        const lines = refreshing.split('\n');

        // Then - curl, env and the programs of apt are the system's, and apt's script sets its folders before it runs a program
        expect(asked).toStrictEqual(['/usr/bin/curl']);
        expect([
            inC(['bun'])[0],
            saidInC(['bun'])[0],
            apt.exact?.asks('tool', [])[0],
            apt.newest?.asks(['tool'], [])[0],
            apt.detect[0],
            apt.dump?.asks[0],
            apt.dry?.asks([], { options: [], update: false })[0],
            simulation('apt', ['tool'])[0],
        ]).toStrictEqual([
            ...Array.from({ length: 2 }, () => '/usr/bin/env'),
            ...Array.from({ length: 2 }, () => '/usr/bin/apt-cache'),
            '/usr/bin/apt-get',
            '/usr/bin/apt-mark',
            ...Array.from({ length: 2 }, () => '/usr/bin/apt-get'),
        ]);
        expect(lines.indexOf(ownPath)).toBe(2);
        expect(lines[1]).toMatch(/^\[ -n "\$HOME" \] \|\| \{ echo /u);
    });
});
