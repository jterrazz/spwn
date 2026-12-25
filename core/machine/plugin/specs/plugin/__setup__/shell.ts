import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Step } from '../../../../../kernel/step/step.ts';
import type { homeOf } from '../../../internal/application/agentry.ts';
import { ownerLine, placesSkill } from '../../../internal/domain/agented.ts';
import { agents } from '../../../internal/domain/agents.ts';
import type { Agent } from '../../../internal/domain/agents.ts';
import { ownPath } from '../../../internal/domain/pathed.ts';
import { stdinOf, wordsOf } from './stdin.ts';

const path = '/usr/bin:/bin';

export const owner = { plugin: '@fleet/lore', sum: `sha256:${'a'.repeat(64)}` };

// value: the plugin a file lists in the apply that drops `@fleet/lore`, giving the same names.
export const twin = { plugin: '@fleet/twin', sum: `sha256:${'b'.repeat(64)}` };

// value: an agent of the table, by its command.
function agentOf(command: string): Agent {
    const found = agents.find((one) => one.command === command);
    if (found === undefined) {
        throw new Error(`no agent ${command}`);
    }
    return found;
}

export const claude = agentOf('claude');
export const codex = agentOf('codex');

// value: the skill `lore` where Claude Code reads it, as a step takes it back.
export const loreOfClaude = { command: 'claude', name: 'lore', place: '.claude/skills/lore' };

// value: words, or a step with what it is handed, run in this computer's own `/bin/sh` world from `/`, with the home and
// the PATH given: the exit.
export function ran(home: string, step: readonly string[] | Step, bin = path): number {
    const done = Bun.spawnSync(wordsOf(step), {
        ...stdinOf(step),
        cwd: '/',
        env: { HOME: home, PATH: bin },
        stderr: 'pipe',
        stdout: 'pipe',
    });
    return done.exitCode ?? -1;
}

// value: the words of a script of Spwn's own, which finds its programs in the folders given in place of the system's; one
// that names no folders of its own is refused, so a proof never runs the system's programs believing it stands for them.
export function finding(words: readonly string[], folders: string): readonly string[] {
    if (!words.some((word) => word.includes(ownPath))) {
        throw new Error('the script names no folders of its own');
    }
    return words.map((word) => word.replace(ownPath, () => `PATH=${folders}; export PATH`));
}

// value: a machine whose one run is this computer's own, from `/`, with the home and the PATH given.
export function shell(home: string, bin: string): Parameters<typeof homeOf>[1] {
    return {
        name: () => 'dev',
        run: async (_context, ...words) => {
            const done = Bun.spawnSync([...words], {
                cwd: '/',
                env: { HOME: home, PATH: bin },
                stderr: 'pipe',
                stdout: 'pipe',
            });
            return await Promise.resolve({
                exit: done.exitCode ?? -1,
                output: done.stdout.toString(),
            });
        },
    };
}

// value: a folder of programs holding only those named, each a link to this computer's own.
export function programs(root: string, names: readonly string[]): string {
    const bin = join(root, 'bin');
    mkdirSync(bin);
    for (const name of names) {
        symlinkSync(Bun.which(name, { PATH: path }) ?? `/usr/bin/${name}`, join(bin, name));
    }
    return bin;
}

// value: the very words of a step, its repository's address replaced by a local one, as a guest runs them.
export function local(step: Step, url: string): readonly string[] {
    const words = [...step.run()];
    words[4] = url;
    return words;
}

// value: every folder the proofs made, removed after each.
export const roots: string[] = [];

// value: a home of the proof's own, and a repository beside it whose one commit holds the skill `lore` with its
// `SKILL.md`, a folder `empty` with none, served to a fetch by its full id.
export function world(): { home: string; url: string; commit: string; root: string } {
    const made = mkdtempSync(join(tmpdir(), 'spwn-agents-'));
    const root = realpathSync(made);
    roots.push(root);
    const home = join(root, 'home');
    const repo = join(root, 'repo');
    mkdirSync(home);
    mkdirSync(join(repo, 'skills', 'lore'), { recursive: true });
    mkdirSync(join(repo, 'skills', 'empty'), { recursive: true });
    writeFileSync(join(repo, 'skills', 'lore', 'SKILL.md'), '---\nname: lore\n---\nLore.\n');
    writeFileSync(join(repo, 'skills', 'empty', 'README.md'), 'none\n');
    const git = (...args: readonly string[]): string => {
        const done = Bun.spawnSync(
            ['git', '-c', 'user.name=proof', '-c', 'user.email=proof@spwn.invalid', ...args],
            { cwd: repo, env: { HOME: root, PATH: path }, stderr: 'pipe', stdout: 'pipe' },
        );
        return done.stdout.toString().trim();
    };
    git('init', '-q');
    git('config', 'uploadpack.allowAnySHA1InWant', 'true');
    git('add', '.');
    git('commit', '-q', '-m', 'one');
    return { commit: git('rev-parse', 'HEAD'), home, root, url: `file://${repo}` };
}

export function skill(
    name: string,
    at: string,
    folder = 'skills/lore',
): {
    readonly skill: { readonly name: string; readonly summary: string };
    readonly from: { readonly repo: string; readonly path: string; readonly ref: string };
} {
    return {
        from: { path: folder, ref: at, repo: 'someone/lore' },
        skill: { name, summary: 'Lore.' },
    };
}

export function place(
    at: { home: string; url: string },
    name: string,
    commit: string,
    folder?: string,
): number {
    const one = skill(name, commit, folder);
    return ran(at.home, local(placesSkill(owner, claude, one.skill, one.from), at.url));
}

// value: the owner's file with the servers given, as jq writes it: his keys in their order, his big number untouched.
export function jqText(servers: Readonly<Record<string, unknown>>): string {
    const shaped = JSON.stringify({ theme: 'dark', n: 0, mcpServers: servers }, undefined, 2);
    return `${shaped.replace('"n": 0', '"n": 12345678901234567890')}\n`;
}

export function text(file: string): string {
    return existsSync(file) ? readFileSync(file, 'utf8') : '';
}

// value: the lines of a TOML block of the server `lore` as the plugin given writes them.
export function body(who: { readonly plugin: string; readonly sum: string }): string {
    return `${ownerLine(who)}\n[mcp_servers.lore]\ncommand = "npx"`;
}
