import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { placesSkill } from '../../../../internal/domain/agented.ts';
import { claude, finding, local, owner, skill, world } from '../../__setup__/shell.ts';

const path = '/usr/bin:/bin';

// value: a home whose skill `lore` is placed by the real script from a repository of two versions, its fetches held back
// while the home holds `slow`, each then writing its own number there first.
export function dated() {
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
