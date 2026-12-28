import {
    chmodSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { finding } from '../../../__tests__/plugin/shell.ts';
import { placesSkill } from '../../../internal/domain/agented.ts';
import { agents } from '../../../internal/domain/agents.ts';

const homes: string[] = [];

function ran(env: Readonly<Record<string, string>>, ...words: string[]): string {
    const done = Bun.spawnSync(words, { env });
    if (done.exitCode !== 0) {
        throw new Error(done.stderr.toString());
    }
    return done.stdout.toString().trim();
}

// value: a home, a repository that holds a skill, a git that notes the configuration it fetches with, and a `du` that
// weighs what was fetched; once the home holds `slow`, the fetch does not end and weighs more than the limit.
function ground() {
    const home = mkdtempSync(join(tmpdir(), 'skill-'));
    homes.push(home);
    // value: with no configuration of the computer: the git of a Mac names the keychain there.
    const env = {
        GIT_CONFIG_NOSYSTEM: '1',
        HOME: home,
        PATH: '/usr/bin:/bin:/usr/local/bin',
    };
    const repo = join(home, 'origin');
    mkdirSync(join(repo, 'skills/lore'), { recursive: true });
    writeFileSync(join(repo, 'skills/lore/SKILL.md'), 'name: lore\n');
    const git = ['git', '-C', repo, '-c', 'user.name=a', '-c', 'user.email=a@example.com'];
    ran(env, ...git, 'init', '-q');
    ran(env, ...git, 'add', '.');
    ran(env, ...git, 'commit', '-qm', 'one');
    const ref = ran(env, ...git, 'rev-parse', 'HEAD');
    const bin = join(home, 'bin');
    mkdirSync(bin);
    const real = ran(env, '/bin/sh', '-c', 'command -v git');
    const doubles = {
        du: String.raw`if [ -e "$HOME/slow" ]; then printf "600000\t.\n"; else printf "8\t.\n"; fi`,
        git: `echo "$*" >> "$HOME/words"\ncase " $* " in *" fetch "*) ls -l "$GIT_CONFIG_GLOBAL" | cut -c1-10 > "$HOME/mode"; cp "$GIT_CONFIG_GLOBAL" "$HOME/used"; [ ! -e "$HOME/slow" ] || exec sleep 5 ;; esac\nexec ${real} "$@"`,
    };
    for (const [name, body] of Object.entries(doubles)) {
        writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`);
        chmodSync(join(bin, name), 0o755);
    }
    const place = (from = repo) => {
        const [agent] = agents;
        if (agent === undefined) {
            throw new Error('no agent');
        }
        const words = [
            ...placesSkill(
                { plugin: 'lore', sum: 'sha256:0' },
                agent,
                { name: 'lore', summary: 'Lore.' },
                { path: 'skills/lore', ref, repo: 'a/b' },
            ).run(),
        ];
        words[4] = from;
        const done = Bun.spawnSync([...finding(words, `${bin}:${env.PATH}`)], { env });
        return {
            errors: done.stderr.toString(),
            exit: done.exitCode,
            skills: join(home, agent.skills),
        };
    };
    return { home, place };
}

afterEach(() => {
    for (const home of homes.splice(0)) {
        rmSync(home, { force: true, recursive: true });
    }
});

describe('fetching', () => {
    test('a skill is fetched with no program of the person’s git configuration but their sign-in', () => {
        // Given - a configuration that names programs, a credential helper, a proxy for one host and an identity
        const { home, place } = ground();
        const note = (name: string) => `!touch ${join(home, name)};`;
        writeFileSync(
            join(home, 'more'),
            '[http "https://git.example/a b"]\n\tproxy = http://proxy.example:1\n',
        );
        writeFileSync(
            join(home, '.gitconfig'),
            `[core]\n\tfsmonitor = touch ${join(home, 'watched')}\n\thooksPath = ${join(home, 'hooks')}\n[credential]\n\thelper =\n\thelper = "${note('helped')} echo \\"a\\\\b\\""\n[include]\n\tpath = ${join(home, 'more')}\n[user]\n\tname = owner\n`,
        );
        const read = (file: string, key: string) =>
            Bun.spawnSync([
                'git',
                'config',
                '--file',
                join(home, file),
                '--get-all',
                key,
            ]).stdout.toString();

        // When - the skill is placed
        const done = place();

        // Then - it is there, nothing the configuration names ran, and git was handed the sign-in as it was written
        expect([
            done.errors,
            done.exit,
            existsSync(join(done.skills, 'lore/SKILL.md')),
        ]).toStrictEqual(['', 0, true]);
        expect(existsSync(join(home, 'watched'))).toBe(false);
        expect(read('used', 'credential.helper')).toBe(read('.gitconfig', 'credential.helper'));
        expect(read('used', 'http.https://git.example/a b.proxy')).toBe('http://proxy.example:1\n');
        expect(readFileSync(join(home, 'used'), 'utf8')).not.toMatch(/fsmonitor|hooksPath|owner/u);
    });

    // invariant: the key of an address may hold a token, and any program of the machine reads the words of another.
    test('no key of the person’s git configuration is a word of a command, and git reads each as it was written', () => {
        // Given - a proxy of an address with a token, a helper of two lines, an empty value and a key with none
        const { home, place } = ground();
        const address = 'https://me:hidden@git.example/a "b"';
        writeFileSync(
            join(home, '.gitconfig'),
            `[http "${address.replaceAll('"', String.raw`\"`)}"]\n\tproxy = http://proxy.example:1\n[credential "https://me:hidden@git.example"]\n\thelper = ""\n\thelper = ${String.raw`"!f() {\n echo \"a\\b\"; }; f"`}\n[http]\n\tsslVerify\n`,
        );
        const listed = (file: string) =>
            Bun.spawnSync([
                'git',
                'config',
                '--file',
                join(home, file),
                '-z',
                '--list',
            ]).stdout.toString();

        // When - the skill is placed
        const { exit } = place();

        // Then - git was handed the same keys by a file only the person reads, and no word of a command held one
        expect([exit, listed('used')]).toStrictEqual([0, listed('.gitconfig')]);
        expect(readFileSync(join(home, 'mode'), 'utf8')).toBe('-rw-------\n');
        expect(readFileSync(join(home, 'words'), 'utf8')).not.toContain('hidden');
    });

    test('a source that cannot be fetched leaves nothing behind', () => {
        // Given - no configuration, and a source that is not there
        const { home, place } = ground();

        // Then - the step fails and its folder is gone
        const { exit, skills } = place(join(home, 'nowhere'));
        expect(exit).not.toBe(0);
        expect(readdirSync(skills)).toStrictEqual([]);
    });

    test('a source larger than the limit is stopped by its address and leaves nothing behind', () => {
        // Given - a fetch that does not end and already weighs more than the limit
        const { home, place } = ground();
        writeFileSync(join(home, 'slow'), '');

        // Then - it is cut, the refusal says so, and its folder is gone
        const { errors, exit, skills } = place();
        expect(exit).toBe(1);
        expect(errors).toContain(
            `${join(home, 'origin')} could not be fetched whole within 5 minutes and 512 MiB`,
        );
        expect(readdirSync(skills)).toStrictEqual([]);
    });
});
