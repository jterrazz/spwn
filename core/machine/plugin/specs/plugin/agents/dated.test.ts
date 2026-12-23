import { settled } from '@spwn/test/double';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { placesSkill } from '../../../internal/domain/agented.ts';
import { claude, finding, local, owner, roots, skill, world } from '../__setup__/shell.ts';

const path = '/usr/bin:/bin';

// value: a home whose skill `lore` is placed by the real script from a repository of two versions, its fetches held back
// while the home holds `slow`, each then writing its own number there first.
function dated() {
    const { commit, home, root, url } = world();
    const bin = join(root, 'bin');
    const repo = join(root, 'repo');
    const place = join(home, '.claude/skills/lore');
    const real = Bun.which('git', { PATH: path }) ?? 'git';
    mkdirSync(bin);
    writeFileSync(
        join(bin, 'git'),
        `#!/bin/sh\ncase " $* " in *" fetch "*) echo "$*" >> "$HOME/asked"; if [ -e "$HOME/during" ]; then . "$HOME/during"; fi; if [ -e "$HOME/slow" ]; then echo $$ > "$HOME/pid"; mv "$HOME/pid" "$HOME/seen"; exec sleep 60; fi ;; esac\nexec ${real} "$@"\n`,
        { mode: 0o755 },
    );
    const git = (...words: readonly string[]): string =>
        Bun.spawnSync(
            [real, '-C', repo, '-c', 'user.name=a', '-c', 'user.email=a@spwn.invalid', ...words],
            { env: { HOME: root, PATH: path } },
        )
            .stdout.toString()
            .trim();
    writeFileSync(join(repo, 'skills/lore/SKILL.md'), '---\nname: lore\n---\nMore.\n');
    git('commit', '-qam', 'two');
    const latest = git('rev-parse', 'HEAD');
    const words = (at: string, told = (word: string) => word): string[] => {
        const one = skill('lore', at);
        return [
            ...finding(
                local(placesSkill(owner, claude, one.skill, one.from), url),
                `${bin}:${path}`,
            ),
        ].map(told);
    };
    const env = { HOME: home, PATH: path };
    const places = (at = latest, told?: (word: string) => string) => {
        const done = Bun.spawnSync(words(at, told), { cwd: '/', env });
        return { exit: done.exitCode, says: `${done.stdout.toString()}${done.stderr.toString()}` };
    };
    return {
        // value: how many times git was asked to fetch since the count was last taken.
        asked: (): number => {
            const file = join(home, 'asked');
            const lines = existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n') : [];
            rmSync(file, { force: true });
            return lines.length;
        },
        begin: () =>
            Bun.spawn(words(latest), { cwd: '/', env, stderr: 'ignore', stdout: 'ignore' }),
        commit,
        home,
        latest,
        // value: the words of the skill's mark.
        mark: (): readonly string[] =>
            readFileSync(join(place, '.spwn-skill'), 'utf8').trim().split(' '),
        // value: the skill as an older Spwn left it: the first version, and a mark that names it and no sum.
        older: (named = commit): void => {
            places(commit);
            writeFileSync(join(place, '.spwn-skill'), `${url} skills/lore ${named}\n`);
        },
        place,
        places,
        // value: what the folder of skills holds, by name.
        skills: (): readonly string[] => readdirSync(join(home, '.claude/skills')).toSorted(),
        url,
    };
}

const stays = '~/.claude/skills/lore stays: ';

// value: whether a program still runs.
function runs(pid: number): boolean {
    try {
        return process.kill(pid, 0);
    } catch {
        return false;
    }
}

// value: a placing held back in its fetch, and the number of that fetch.
async function held(at: ReturnType<typeof dated>) {
    writeFileSync(join(at.home, 'slow'), '');
    const script = at.begin();
    while (!existsSync(join(at.home, 'seen'))) {
        await Bun.sleep(5);
    }
    return { fetch: Number(readFileSync(join(at.home, 'seen'), 'utf8')), script };
}

// value: the line of a list of mounts for one place.
const mount = (where: string): string => `30 22 0:21 /mine ${where} rw - ext4 /dev/sda1 rw\n`;

// invariant: a skill an older Spwn placed has a mark with no sum, so its update compares it with the version its mark names.
describe('dated', () => {
    afterEach(settled);

    afterAll(() => {
        for (const root of roots.splice(0)) {
            rmSync(root, { force: true, recursive: true });
        }
    });

    test('an untouched skill of an older Spwn is updated, and its mark now holds a sum', () => {
        // Given - the first version, as an older Spwn left it, opened in the Finder
        const at = dated();
        at.older();
        writeFileSync(join(at.place, '.DS_Store'), 'icons');

        // When - the next version is placed
        const done = at.places();

        // Then - it is there, nothing is said, and the next edit will be known by the sum
        expect([done, readFileSync(join(at.place, 'SKILL.md'), 'utf8')]).toStrictEqual([
            { exit: 0, says: '' },
            '---\nname: lore\n---\nMore.\n',
        ]);
        const mark = at.mark();
        expect(mark.slice(0, -1)).toStrictEqual([
            at.url,
            'skills/lore',
            at.latest,
            owner.plugin,
            owner.sum,
        ]);
        expect(mark.at(-1)).toMatch(/^[0-9a-f]{64}$/u);
        expect(at.skills()).toStrictEqual(['lore']);
    });

    test.each([
        ['a file changed', 'SKILL.md'],
        ['a file added', 'notes.md'],
    ])('a skill of an older Spwn with %s stays, and the update names it', (_what, file) => {
        // Given - the first version, as an older Spwn left it, then edited
        const at = dated();
        at.older();
        writeFileSync(join(at.place, file), 'mine\n');

        // When - the next version is placed, twice
        const first = at.places();
        const mark = at.mark();
        const second = at.places();

        // Then - the person's words are there, and the mark still names the first version, now with its sum
        expect(first).toStrictEqual({
            exit: 0,
            says: `${stays}it changed after Spwn placed it\n`,
        });
        expect(readFileSync(join(at.place, file), 'utf8')).toBe('mine\n');
        expect([mark[2], mark.length, second.exit]).toStrictEqual([at.commit, 6, 1]);
        expect(at.skills()).toStrictEqual(['lore']);
    });

    test.each([
        ['is gone', 'e'.repeat(40), 'unknown'],
        ['is no commit', '--upload-pack=x', 'unknown'],
        ['is not named', '', undefined],
    ])(
        'a skill of an older Spwn whose version %s stays, and the update names it',
        (_what, named, word) => {
            // Given - the first version, untouched, its mark naming what cannot be fetched
            const at = dated();
            at.older(named);
            const before = readFileSync(join(at.place, '.spwn-skill'), 'utf8');

            // When - the next version is placed, twice
            const done = [at.places(), at.places()];

            // Then - it is doubted, not written over, and its mark says no more than that nothing can be told
            const doubt = {
                exit: 0,
                says: `${stays}the version Spwn placed there cannot be fetched any more, so Spwn cannot tell whether you changed it\n`,
            };
            expect(done).toStrictEqual([doubt, doubt]);
            const after = readFileSync(join(at.place, '.spwn-skill'), 'utf8');
            expect([
                readFileSync(join(at.place, 'SKILL.md'), 'utf8'),
                after.startsWith(before.trim()),
                at.mark()[5],
            ]).toStrictEqual(['---\nname: lore\n---\nLore.\n', true, word]);
        },
    );

    // invariant: the words of a mark are a person's to change, so git is handed none that is not a public address, a folder
    // of a repository and a full commit.
    test.each([
        ['a program for an address', ['ext::sh -c x', 'skills/lore', 'c'.repeat(40)], 1],
        ['a file for an address', ['file:///etc', 'skills/lore', 'c'.repeat(40)], 1],
        ['another site', ['https://example.invalid/a/b.git', 'skills/lore', 'c'.repeat(40)], 1],
        ['a folder above', ['', 'skills/../../lore', 'c'.repeat(40)], 1],
        ['a folder that reads as an option', ['', '-lore', 'c'.repeat(40)], 1],
        ['a folder from the root', ['', '/lore', 'c'.repeat(40)], 1],
        ['a short commit', ['', 'skills/lore', 'c'.repeat(39)], 1],
        ['a branch', ['', 'skills/lore', 'main'.repeat(10)], 1],
        ['nothing of the kind', ['', 'skills/lore', 'c'.repeat(40)], 2],
    ] as const)(
        'a mark that names %s is handed to git as many times as it may be',
        (_what, [address, folder, commit], times) => {
            // Given - a skill of an older Spwn whose mark a person changed
            const at = dated();
            at.older();
            const words = [address === '' ? at.url : address, folder, commit].join(' ');
            writeFileSync(join(at.place, '.spwn-skill'), `${words}\n`);
            at.asked();

            // When - the next version is placed
            const done = at.places();

            // Then - git fetched that version, and the one of the mark only when its words are safe
            expect([done.exit, at.asked()]).toStrictEqual([0, times]);
        },
    );

    test('what is mounted in a skill while its older version is fetched keeps the whole folder', () => {
        // Given - an untouched older skill, a list of mounts with none in it, and one that comes during the second fetch
        const at = dated();
        at.older();
        const list = join(at.home, 'mounts');
        writeFileSync(list, mount('/elsewhere'));
        writeFileSync(join(at.home, 'coming'), mount(`${at.place}/mnt`));
        writeFileSync(
            join(at.home, 'during'),
            `case "$*" in *${at.commit}*) cat "$HOME/coming" >> "$HOME/mounts" ;; esac\n`,
        );

        // When - the next version is placed
        const done = at.places(at.latest, (word) =>
            word.replaceAll('/proc/self/mountinfo', () => list),
        );

        // Then - it is refused, and the first version is there
        expect(done.exit).toBe(1);
        expect(done.says).toStartWith('something is mounted in ~/.claude/skills/lore');
        expect(readFileSync(join(at.place, 'SKILL.md'), 'utf8')).toContain('Lore.');
    });

    test.each(['SIGHUP', 'SIGINT', 'SIGTERM'] as const)(
        'a fetch stopped by %s ends, and leaves no file that may hold a token',
        async (signal) => {
            // Given - a fetch that never ends
            const at = dated();
            const { fetch, script } = await held(at);

            // When - the script is stopped
            script.kill(signal);
            const exit = await script.exited;
            const left = runs(fetch);
            if (left) {
                process.kill(fetch, 'SIGKILL');
            }

            // Then - git ended with it, and its folder is gone
            expect([exit, left, at.skills()]).toStrictEqual([1, false, []]);
        },
    );

    test('what a killed fetch left goes at the next one, and nothing else', async () => {
        // Given - a killed script's folder, a person's named alike, one of a fetch that runs, a dead one a person wrote in
        const at = dated();
        const { fetch, script } = await held(at);
        script.kill('SIGKILL');
        await script.exited;
        process.kill(fetch, 'SIGKILL');
        rmSync(join(at.home, 'slow'));
        const before = at.skills().length;
        const made = (name: string, files: Readonly<Record<string, string>>): void => {
            mkdirSync(join(at.home, '.claude/skills', name));
            for (const [file, text] of Object.entries(files)) {
                writeFileSync(join(at.home, '.claude/skills', name, file), text);
            }
        };
        made('.spwn-skill.person', { 'notes.md': 'mine\n' });
        made('.spwn-skill.living', { gitconfig: 'token', pid: `${process.pid}\n` });
        made('.spwn-skill.shared', { gitconfig: 'token', 'notes.md': 'mine\n', pid: `${fetch}\n` });

        // When - the skill is placed
        const done = at.places();

        // Then - the dead one is gone, the token with it, and every file of a person's is there
        const has = (file: string): boolean => existsSync(join(at.home, '.claude/skills', file));
        expect([before, done]).toStrictEqual([1, { exit: 0, says: '' }]);
        expect(at.skills()).toStrictEqual([
            '.spwn-skill.living',
            '.spwn-skill.person',
            '.spwn-skill.shared',
            'lore',
        ]);
        expect([
            has('.spwn-skill.living/gitconfig'),
            has('.spwn-skill.person/notes.md'),
            has('.spwn-skill.shared/gitconfig'),
            has('.spwn-skill.shared/notes.md'),
        ]).toStrictEqual([true, true, false, true]);
    });
});
