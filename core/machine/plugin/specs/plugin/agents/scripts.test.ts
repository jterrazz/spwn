import {
    existsSync,
    lstatSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    statSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../../kernel/step/step.ts';
import { homeOf } from '../../../internal/application/agentry.ts';
import {
    blocksServer,
    entersServer,
    markOf,
    placesSkill,
    unentersServer,
} from '../../../internal/domain/agented.ts';
import { agents, markersOf } from '../../../internal/domain/agents.ts';
import type { Agent } from '../../../internal/domain/agents.ts';

const path = '/usr/bin:/bin';

const owner = { plugin: '@fleet/lore', sum: `sha256:${'a'.repeat(64)}` };

// value: an agent of the table, by its command.
function agentOf(command: string): Agent {
    const found = agents.find((one) => one.command === command);
    if (found === undefined) {
        throw new Error(`no agent ${command}`);
    }
    return found;
}

const claude = agentOf('claude');
const codex = agentOf('codex');

// value: words run in this computer's own `/bin/sh` world from `/`, with the home given: the exit.
function ran(home: string, words: readonly string[]): number {
    const done = Bun.spawnSync([...words], {
        cwd: '/',
        env: { HOME: home, PATH: path },
        stderr: 'pipe',
        stdout: 'pipe',
    });
    return done.exitCode;
}

// value: a machine whose one run is this computer's own, from `/`, with the home and the PATH given.
function shell(home: string, bin: string): Parameters<typeof homeOf>[1] {
    return {
        name: () => 'dev',
        run: async (_context, ...words) => {
            const done = Bun.spawnSync([...words], {
                cwd: '/',
                env: { HOME: home, PATH: bin },
                stderr: 'pipe',
                stdout: 'pipe',
            });
            return await Promise.resolve({ exit: done.exitCode, output: done.stdout.toString() });
        },
    };
}

// value: a folder of programs holding only those named, each a link to this computer's own.
function programs(root: string, names: readonly string[]): string {
    const bin = join(root, 'bin');
    mkdirSync(bin);
    for (const name of names) {
        symlinkSync(Bun.which(name, { PATH: path }) ?? `/usr/bin/${name}`, join(bin, name));
    }
    return bin;
}

// value: the very words of a step, its repository's address replaced by a local one, as a guest runs them.
function local(step: Step, url: string): readonly string[] {
    const words = [...step.run()];
    words[4] = url;
    return words;
}

// value: every folder the proofs made, removed after each.
const roots: string[] = [];

// value: a home of the proof's own, and a repository beside it whose one commit holds the skill `lore` with its
// `SKILL.md`, a folder `empty` with none, served to a fetch by its full id.
function world(): { home: string; url: string; commit: string; root: string } {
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

function skill(
    name: string,
    at: string,
    folder = 'skills/lore',
): {
    readonly skill: { readonly name: string; readonly summary: string };
    readonly from: { readonly repo: string; readonly path: string; readonly commit: string };
} {
    return {
        from: { commit: at, path: folder, repo: 'someone/lore' },
        skill: { name, summary: 'Lore.' },
    };
}

function place(
    at: { home: string; url: string },
    name: string,
    commit: string,
    folder?: string,
): number {
    const one = skill(name, commit, folder);
    return ran(at.home, local(placesSkill(owner, claude, one.skill, one.from), at.url));
}

// value: the owner's file with the servers given, as jq writes it: his keys in their order, his big number untouched.
function jqText(servers: Readonly<Record<string, unknown>>): string {
    const shaped = JSON.stringify({ theme: 'dark', n: 0, mcpServers: servers }, undefined, 2);
    return `${shaped.replace('"n": 0', '"n": 12345678901234567890')}\n`;
}

function text(file: string): string {
    return existsSync(file) ? readFileSync(file, 'utf8') : '';
}

describe('scripts', () => {
    afterEach(() => {
        for (const root of roots.splice(0)) {
            rmSync(root, { force: true, recursive: true });
        }
    });

    // invariant: a skill lands only as the very commit it names, holding a `SKILL.md` whose name is the skill's, and
    // never over a folder of the owner's; one Spwn placed at another commit is placed again.
    test('a skill is placed only from its commit, checked, and never over the owner', () => {
        // Given - the repository's commit, another id, a branch name, a folder with no SKILL.md, another name
        const at = world();
        const dest = join(at.home, '.claude', 'skills', 'lore');
        const other = 'f'.repeat(40);

        // When - each is placed in turn
        const wrongId = place(at, 'lore', other);
        const branch = place(at, 'lore', 'HEAD');
        const noSkill = place(at, 'lore', at.commit, 'skills/empty');
        const wrongName = place(at, 'other', at.commit);
        const nothingYet = existsSync(dest);
        const right = place(at, 'lore', at.commit);
        const mark = text(join(dest, '.spwn-skill'));
        writeFileSync(join(dest, '.spwn-skill'), `${markOf(skill('lore', other).from)}\n`);
        const again = place(at, 'lore', at.commit);
        const owners = join(at.home, '.claude', 'skills', 'mine');
        mkdirSync(owners, { recursive: true });
        writeFileSync(join(owners, 'SKILL.md'), 'his\n');
        const overHis = place(at, 'mine', at.commit);

        // Then - every wrong one refused with nothing placed, the right one placed with its mark, the owner's kept
        expect([
            [wrongId, branch, noSkill, wrongName].map((exit) => exit !== 0),
            nothingYet,
            [right, again],
            mark,
            text(join(dest, '.spwn-skill')),
            text(join(dest, 'SKILL.md')),
            overHis !== 0,
            text(join(owners, 'SKILL.md')),
        ]).toStrictEqual([
            [true, true, true, true],
            false,
            [0, 0],
            `${at.url} skills/lore ${at.commit} ${owner.plugin} ${owner.sum}\n`,
            `${at.url} skills/lore ${at.commit} ${owner.plugin} ${owner.sum}\n`,
            '---\nname: lore\n---\nLore.\n',
            true,
            'his\n',
        ]);
    });

    // invariant: an entry is written by its key alone, every other byte of meaning kept as jq reads it, and never over
    // an entry of the owner's; taken back, only the one the ledger says Spwn wrote goes.
    test("a JSON entry is written by its key, keeps the owner's keys, and refuses his entry", () => {
        // Given - Claude Code's file with his theme, a big number and his own server
        const at = world();
        const file = join(at.home, '.claude.json');
        const his =
            '{"theme":"dark","n":12345678901234567890,"mcpServers":{"mine":{"command":"mine"}}}\n';
        writeFileSync(file, his);
        const now = { args: ['-y', 'lore-mcp@1.2.3'], command: 'npx', type: 'stdio' };

        // When - Spwn's server is written, then taken back, then written over his own `lore`
        const entered = ran(
            at.home,
            entersServer(owner, claude, 'lore', { before: null, now }).run(),
        );
        const written = text(file);
        const ledger: unknown = JSON.parse(text(join(at.home, '.claude', 'spwn-mcp.json')));
        const taken = ran(at.home, unentersServer('@fleet/lore', claude, 'lore', now).run());
        const after = text(file);
        writeFileSync(file, '{"mcpServers":{"lore":{"command":"his"}}}\n');
        const over = ran(at.home, entersServer(owner, claude, 'lore', { before: null, now }).run());

        // Then - his keys stay through both, in their order, the big number as he wrote it; his `lore` refuses the step
        expect([entered, written, ledger, taken, after, over !== 0, text(file)]).toStrictEqual([
            0,
            jqText({ mine: { command: 'mine' }, lore: now }),
            { lore: { entry: now, plugin: owner.plugin, sum: owner.sum } },
            0,
            jqText({ mine: { command: 'mine' } }),
            true,
            '{"mcpServers":{"lore":{"command":"his"}}}\n',
        ]);
    });

    // invariant: a block is cut only whole: his lines around it stay, and markers out of their pairs keep every line.
    test.each([
        ['no block', 'model = "o9"\n[profile.x]\n', 'model = "o9"\n[profile.x]\n'],
        [
            'a block in the middle',
            `model = "o9"\n${markersOf('lore')[0]}\nold\n${markersOf('lore')[1]}\n[profile.x]\n`,
            'model = "o9"\n[profile.x]\n',
        ],
        [
            'a start with no end',
            `model = "o9"\n${markersOf('lore')[0]}\n[mcp_servers.mine]\n[profile.x]\n`,
            `model = "o9"\n${markersOf('lore')[0]}\n[mcp_servers.mine]\n[profile.x]\n`,
        ],
        [
            'an end before its start',
            `model = "o9"\n${markersOf('lore')[1]}\n[mcp_servers.mine]\n${markersOf('lore')[0]}\n[profile.x]\n`,
            `model = "o9"\n${markersOf('lore')[1]}\n[mcp_servers.mine]\n${markersOf('lore')[0]}\n[profile.x]\n`,
        ],
    ])('a TOML block is cut only whole, his lines kept: %s', (_what, before, kept) => {
        // Given - Codex's file
        const at = world();
        const file = join(at.home, '.codex', 'config.toml');
        mkdirSync(join(at.home, '.codex'));
        writeFileSync(file, before);
        const [start, end] = markersOf('lore');

        // When - Spwn's block is written
        const exit = ran(at.home, blocksServer('@fleet/lore', codex, 'lore', 'new').run());

        // Then - his lines all stay, and the block is at the end
        expect([exit, text(file)]).toStrictEqual([0, `${kept}${start}\nnew\n${end}\n`]);
    });

    // invariant: a configuration his dotfiles link stays a link, and the file it names is written, its mode kept.
    test.each([
        ['JSON', '.claude.json', '{"theme":"dark"}\n'],
        ['TOML', '.codex/config.toml', 'model = "o9"\n'],
    ])('a linked %s configuration stays linked, its mode kept', (format, config, content) => {
        // Given - the configuration a link to a file of his dotfiles, readable by all
        const at = world();
        const target = join(at.root, 'dotfiles', 'config');
        mkdirSync(join(at.root, 'dotfiles'));
        writeFileSync(target, content, { mode: 0o644 });
        const link = join(at.home, config);
        mkdirSync(join(link, '..'), { recursive: true });
        symlinkSync(target, link);
        const now = { args: ['-y', 'lore-mcp@1.2.3'], command: 'npx', type: 'stdio' };

        // When - Spwn's server is written
        const step =
            format === 'JSON'
                ? entersServer(owner, claude, 'lore', { before: null, now })
                : blocksServer('@fleet/lore', codex, 'lore', 'new');
        const exit = ran(at.home, step.run());

        // Then - still a link, the file behind it written, its mode as it was
        expect([
            exit,
            lstatSync(link).isSymbolicLink(),
            text(target).includes('lore'),
            (statSync(target).mode % 0o1000).toString(8),
        ]).toStrictEqual([0, true, true, '644']);
    });

    // invariant: the one read of the home answers every mark of Spwn's in a folder of skills, whatever their names, and
    // whether `git` and `jq` are on the PATH, each only when it is.
    test.each([
        ['with git and jq', ['cat', 'uname', 'git', 'jq'], [true, true]],
        ['without git', ['cat', 'uname', 'jq'], [false, true]],
        ['with neither', ['cat', 'uname'], [false, false]],
    ])('the home is read %s', async (_what, names, tools) => {
        // Given - two skills Spwn placed for Claude Code, and a PATH of the programs named
        const at = world();
        for (const name of ['lore', 'old']) {
            mkdirSync(join(at.home, '.claude', 'skills', name), { recursive: true });
            writeFileSync(join(at.home, '.claude', 'skills', name, '.spwn-skill'), `${name}\n`);
        }
        const bin = programs(at.root, names);

        // When - the home is read for the marks of Claude Code's folder and its configuration
        const home = await homeOf(background(), shell(at.home, bin), [
            '.claude/skills/*/.spwn-skill',
            '.claude.json',
        ]);

        // Then - both marks by their paths, the absent configuration, and the tools found
        expect([
            [...home.at].map(([one, seen]) => [one, seen.kind, seen.text]),
            [home.git, home.jq],
        ]).toStrictEqual([
            [
                ['.claude/skills/lore/.spwn-skill', 'file', 'lore\n'],
                ['.claude/skills/old/.spwn-skill', 'file', 'old\n'],
                ['.claude.json', 'none', ''],
            ],
            tools,
        ]);
    });
});
