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
        `#!/bin/sh\ncase " $* " in *" fetch "*) if [ -e "$HOME/slow" ]; then echo $$ > "$HOME/pid"; mv "$HOME/pid" "$HOME/seen"; exec sleep 60; fi ;; esac\nexec ${real} "$@"\n`,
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
    const words = (at: string): string[] => {
        const one = skill('lore', at);
        return [
            ...finding(
                local(placesSkill(owner, claude, one.skill, one.from), url),
                `${bin}:${path}`,
            ),
        ];
    };
    const env = { HOME: home, PATH: path };
    const places = (at = latest) => {
        const done = Bun.spawnSync(words(at), { cwd: '/', env });
        return { exit: done.exitCode, says: `${done.stdout.toString()}${done.stderr.toString()}` };
    };
    return {
        begin: () =>
            Bun.spawn(words(latest), { cwd: '/', env, stderr: 'ignore', stdout: 'ignore' }),
        commit,
        home,
        latest,
        place,
        places,
        // value: what the folder of skills holds, by name.
        skills: (): readonly string[] => readdirSync(join(home, '.claude/skills')).toSorted(),
        url,
    };
}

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

// invariant: a step that places a skill leaves nothing of its fetch behind, and nothing of a person's goes.
describe('dated', () => {
    afterEach(settled);

    afterAll(() => {
        for (const root of roots.splice(0)) {
            rmSync(root, { force: true, recursive: true });
        }
    });

    // invariant: a skill whose mark holds no sum of what was placed cannot be told from an edited one, so its step refuses
    // and leaves every file there.
    test('a skill whose mark holds no sum is not written over', () => {
        // Given - the first version, its mark cut to what it was placed from
        const at = dated();
        at.places(at.commit);
        const mark = `${at.url} skills/lore ${at.commit}\n`;
        writeFileSync(join(at.place, '.spwn-skill'), mark);

        // When - the next version is placed
        const done = at.places();

        // Then - the step fails and says where it stays, and the first version and its mark are there
        expect(done).toStrictEqual({
            exit: 1,
            says: '~/.claude/skills/lore stays: it is no longer as Spwn placed it\n',
        });
        expect([
            readFileSync(join(at.place, 'SKILL.md'), 'utf8'),
            readFileSync(join(at.place, '.spwn-skill'), 'utf8'),
            at.skills(),
        ]).toStrictEqual(['---\nname: lore\n---\nLore.\n', mark, ['lore']]);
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
