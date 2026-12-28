import { settled } from '@spwn/test/double';
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { commit, dev, loreNotices, loreSteps, skilled } from '../../../__tests__/plugin/agented.ts';
import {
    claude,
    finding,
    local,
    owner,
    roots,
    skill,
    world,
} from '../../../__tests__/plugin/shell.ts';
import { homeOf } from '../../../internal/application/agentry.ts';
import { placesSkill } from '../../../internal/domain/agented.ts';

// value: what a Mac holds: Apple's developer tools, whose Git `/usr/bin/git` then is, there, never installed, or removed
// by hand, which the Mac still names; and Homebrew's Git.
type Holds = { readonly brewed: boolean; readonly tools: 'gone' | 'none' | 'there' };

// value: a program of a folder, whose body is the shell's.
function program(folder: string, name: string, body: string): void {
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, name), `#!/bin/sh\n${body}\n`);
    chmodSync(join(folder, name), 0o755);
}

// value: the line by which a program notes that it ran, and the one by which it goes on as this computer's own Git.
const notes = (word: string): string => `echo "${word}" >> "$HOME/asked"`;
const real = 'PATH=/usr/bin:/bin exec git "$@"';

// value: a Mac as Spwn's scripts see it: its system's Git, a stub that opens Apple's install window when the tools are
// missing, the program that says where the tools are, and Homebrew's Git; each writes in `asked` that it ran.
function mac(holds: Holds) {
    const at = world();
    const [bin, brew] = [join(at.root, 'bin'), join(at.root, 'brew')];
    program(bin, 'uname', 'echo Darwin');
    const named = holds.tools === 'gone' ? join(at.root, 'gone') : at.root;
    const where = holds.tools === 'none' ? 'exit 2' : `echo '${named}'`;
    program(bin, 'xcode-select', `${notes('xcode-select $*')}; ${where}`);
    const there = holds.tools === 'there';
    program(bin, 'git', there ? `${notes('system')}; ${real}` : `${notes('window')}; exit 1`);
    if (holds.brewed) {
        program(brew, 'git', `${notes('homebrew')}; ${real}`);
    }
    const placed = (words: readonly string[]): readonly string[] =>
        finding(words, `${bin}:/usr/bin:/bin`).map((word) =>
            word
                .replaceAll('/usr/bin/git', join(bin, 'git'))
                .replaceAll('/opt/homebrew/bin/git', join(brew, 'git'))
                .replaceAll('/usr/local/bin/git', join(at.root, 'none')),
        );
    const run = (words: readonly string[]) => {
        const done = Bun.spawnSync([...placed(words)], { cwd: '/', env: { HOME: at.home } });
        return {
            errors: done.stderr.toString(),
            exit: done.exitCode ?? -1,
            output: done.stdout.toString(),
        };
    };
    const asked = (): readonly string[] => {
        const file = join(at.home, 'asked');
        const lines = existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n') : [];
        return [...new Set(lines)].toSorted();
    };
    return { ...at, asked, run };
}

describe('git', () => {
    afterEach(settled);

    afterAll(() => {
        for (const root of roots.splice(0)) {
            rmSync(root, { force: true, recursive: true });
        }
    });

    // invariant: Spwn never runs the stub of a Mac without Apple's developer tools, which opens their install window,
    // and never asks for that window: it reads where the tools are, and takes Homebrew's Git by its full path.
    test.each<[string, Holds, { exit: number; found: boolean[]; ran: string[] }]>([
        [
            "Apple's tools",
            { brewed: true, tools: 'there' },
            { exit: 0, found: [true, false], ran: ['system'] },
        ],
        [
            "Homebrew's Git alone",
            { brewed: true, tools: 'none' },
            { exit: 0, found: [true, false], ran: ['homebrew'] },
        ],
        [
            "Homebrew's Git and tools removed by hand",
            { brewed: true, tools: 'gone' },
            { exit: 0, found: [true, false], ran: ['homebrew'] },
        ],
        ['neither', { brewed: false, tools: 'none' }, { exit: 1, found: [false, true], ran: [] }],
    ])('on a Mac with %s, a skill is read and placed so', async (_what, holds, wanted) => {
        // Given - the Mac, and a skill of a repository
        const at = mac(holds);
        const { from, skill: lore } = skill('lore', at.commit);
        const step = placesSkill(owner, claude, lore, from);

        // When - its home is read, then the skill is placed
        const reader = {
            name: () => 'mac',
            run: async (_context: unknown, ...words: string[]) =>
                await Promise.resolve(at.run(words)),
        };
        const home = await homeOf(background(), reader, ['.claude.json']);
        const done = at.run(local(step, at.url));

        // Then - Git is found or not, the skill lands or the way out is said, and no window was opened
        expect([home.git, home.stub]).toStrictEqual(wanted.found);
        expect([done.exit, step.root()]).toStrictEqual([wanted.exit, false]);
        expect(existsSync(join(at.home, '.claude/skills/lore/SKILL.md'))).toBe(wanted.exit === 0);
        expect(done.errors.includes('xcode-select --install')).toBe(wanted.exit === 1);
        expect(at.asked()).toStrictEqual([...wanted.ran, 'xcode-select -p']);
    });

    test('a Mac with neither says which skill is not placed, and how to install the tools', async () => {
        // Given - a machine whose only Git is the stub
        const machine = dev(skilled(commit), ['claude']);
        machine.held.delete('git');
        machine.held.add('stub');

        // When - the key is planned
        const documents = { plugins: '["@fleet/claude","@fleet/lore"]' };
        const said = [await loreSteps(machine, documents), await loreNotices(machine, documents)];

        // Then - nothing is placed, and the plan says what to do
        expect(said).toStrictEqual([
            [],
            [
                "@fleet/lore: this Mac has no Git that Spwn can use, so the skill lore is not placed for claude. Install Apple's developer tools with `xcode-select --install`, then plan again",
            ],
        ]);
    });
});
