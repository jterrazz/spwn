import {
    existsSync,
    lstatSync,
    mkdirSync,
    rmSync,
    statSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { homeOf } from '../../../internal/application/agentry.ts';
import {
    blocksServer,
    entersServer,
    markOf,
    placesSkill,
    unentersServer,
    unplacesSkill,
} from '../../../internal/domain/agented.ts';
import { markersOf } from '../../../internal/domain/agents.ts';
import {
    body,
    claude,
    codex,
    finding,
    jqText,
    local,
    loreOfClaude,
    owner,
    place,
    programs,
    ran,
    roots,
    shell,
    skill,
    text,
    twin,
    world,
} from '../__setup__/shell.ts';

// value: the sum of the one file of the skill `lore` as `world` holds it, which its mark ends with.
const sha256 = (told: string): string => new Bun.CryptoHasher('sha256').update(told).digest('hex');
const loreSum = sha256('---\nname: lore\n---\nLore.\n');
const held = sha256(`d .\nf ./SKILL.md ${loreSum}\n`);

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
            `${at.url} skills/lore ${at.commit} ${owner.plugin} ${owner.sum} ${held}\n`,
            `${at.url} skills/lore ${at.commit} ${owner.plugin} ${owner.sum} ${held}\n`,
            '---\nname: lore\n---\nLore.\n',
            true,
            'his\n',
        ]);
    });

    test('a skill edited after its plan was read is not written over', () => {
        // Given - the skill placed, then edited
        const at = world();
        const dest = join(at.home, '.claude', 'skills', 'lore');
        const first = place(at, 'lore', at.commit);
        writeFileSync(join(dest, 'SKILL.md'), 'mine\n');

        // When - it is placed again
        const again = place(at, 'lore', at.commit);

        // Then - the step fails and the person's words are there
        expect([first, again, text(join(dest, 'SKILL.md'))]).toStrictEqual([0, 1, 'mine\n']);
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
        const entered = ran(at.home, entersServer(owner, claude, 'lore', { before: null, now }));
        const written = text(file);
        const ledger: unknown = JSON.parse(text(join(at.home, '.claude', 'spwn-mcp.json')));
        const taken = ran(at.home, unentersServer('@fleet/lore', claude, 'lore', now));
        const after = text(file);
        writeFileSync(file, '{"mcpServers":{"lore":{"command":"his"}}}\n');
        const over = ran(at.home, entersServer(owner, claude, 'lore', { before: null, now }));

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

    // invariant: no entry is nobody's: a step planned over the entry another plugin wrote, which that plugin's take-back
    // removed before the step ran, writes the entry and its ledger entry.
    test('a JSON entry planned over an entry taken back since is written', () => {
        // Given - Claude Code's file with his theme and no `lore`, the step planned over @fleet/pack's entry
        const at = world();
        const file = join(at.home, '.claude.json');
        writeFileSync(file, '{"theme":"dark"}\n');
        const now = { args: ['-y', 'lore-mcp@1.2.3'], command: 'npx', type: 'stdio' };
        const before = { args: ['-y', 'other-mcp@2.0.0'], command: 'npx', type: 'stdio' };

        // When - Spwn's server is written
        const entered = ran(at.home, entersServer(owner, claude, 'lore', { before, now }));
        const ledger = text(join(at.home, '.claude', 'spwn-mcp.json'));

        // Then - the entry is written beside his theme, and the ledger names the plugin
        expect([entered, JSON.parse(text(file)), JSON.parse(ledger)]).toStrictEqual([
            0,
            { mcpServers: { lore: now }, theme: 'dark' },
            { lore: { entry: now, plugin: owner.plugin, sum: owner.sum } },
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
        const exit = ran(at.home, blocksServer('@fleet/lore', codex, 'lore', 'new'));

        // Then - his lines all stay, and the block is at the end
        expect([exit, text(file)]).toStrictEqual([0, `${kept}${start}\nnew\n${end}\n`]);
    });

    // invariant: a skill is taken back only while its mark, read when the step runs, names the plugin it is taken back
    // for: one the plugin added in the same apply placed over it stays.
    test('a skill another plugin placed over in the same apply is not taken back', () => {
        // Given - @fleet/lore's skill, then @fleet/twin's placed over it in the apply that drops @fleet/lore
        const at = world();
        const one = skill('lore', at.commit);
        const dest = join(at.home, '.claude', 'skills', 'lore');
        const first = ran(at.home, local(placesSkill(owner, claude, one.skill, one.from), at.url));
        const over = ran(at.home, local(placesSkill(twin, claude, one.skill, one.from), at.url));

        // When - @fleet/lore's take-back runs after, then @fleet/twin's
        const taken = ran(at.home, unplacesSkill(owner.plugin, loreOfClaude));
        const kept = text(join(dest, '.spwn-skill'));
        const theirs = ran(at.home, unplacesSkill(twin.plugin, loreOfClaude));

        // Then - @fleet/twin's skill stays with its mark through @fleet/lore's take-back, and goes by its own
        expect([[first, over, taken, theirs], kept, existsSync(dest)]).toStrictEqual([
            [0, 0, 0, 0],
            `${at.url} skills/lore ${at.commit} ${twin.plugin} ${twin.sum} ${held}\n`,
            false,
        ]);
    });

    // invariant: an entry is taken back only while the ledger, read when the step runs, says the plugin it is taken
    // back for wrote it: the same entry another plugin wrote in the same apply stays, with its ledger entry.
    test('a JSON entry another plugin wrote over in the same apply is not taken back', () => {
        // Given - @fleet/lore's server, then @fleet/twin's same entry written over it
        const at = world();
        const file = join(at.home, '.claude.json');
        const ledger = join(at.home, '.claude', 'spwn-mcp.json');
        const now = { args: ['-y', 'lore-mcp@1.2.3'], command: 'npx', type: 'stdio' };
        const first = ran(at.home, entersServer(owner, claude, 'lore', { before: null, now }));
        const over = ran(at.home, entersServer(twin, claude, 'lore', { before: now, now }));

        // When - @fleet/lore's take-back runs after, then @fleet/twin's
        const taken = ran(at.home, unentersServer(owner.plugin, claude, 'lore', now));
        const kept = [JSON.parse(text(file)), JSON.parse(text(ledger))];
        const theirs = ran(at.home, unentersServer(twin.plugin, claude, 'lore', now));

        // Then - @fleet/twin's entry and ledger entry stay through @fleet/lore's take-back, and go by its own
        expect([
            [first, over, taken, theirs],
            kept,
            JSON.parse(text(file)),
            JSON.parse(text(ledger)),
        ]).toStrictEqual([
            [0, 0, 0, 0],
            [
                { mcpServers: { lore: now } },
                { lore: { entry: now, plugin: twin.plugin, sum: twin.sum } },
            ],
            { mcpServers: {} },
            {},
        ]);
    });

    // invariant: a block is taken back only while its first line, read when the step runs, says the plugin it is taken
    // back for: the block another plugin wrote in the same apply stays, every line of his around it too.
    test('a TOML block another plugin wrote over in the same apply is not taken back', () => {
        // Given - Codex's file with his model, @fleet/lore's block, then @fleet/twin's written over it
        const at = world();
        const file = join(at.home, '.codex', 'config.toml');
        mkdirSync(join(at.home, '.codex'));
        writeFileSync(file, 'model = "o9"\n');
        const [start, end] = markersOf('lore');
        const first = ran(at.home, blocksServer(owner.plugin, codex, 'lore', body(owner)));
        const over = ran(at.home, blocksServer(twin.plugin, codex, 'lore', body(twin)));

        // When - @fleet/lore's take-back runs after, then @fleet/twin's
        const taken = ran(at.home, blocksServer(owner.plugin, codex, 'lore', ''));
        const kept = text(file);
        const theirs = ran(at.home, blocksServer(twin.plugin, codex, 'lore', ''));

        // Then - @fleet/twin's block stays through @fleet/lore's take-back, and goes by its own
        expect([[first, over, taken, theirs], kept, text(file)]).toStrictEqual([
            [0, 0, 0, 0],
            `model = "o9"\n${start}\n${body(twin)}\n${end}\n`,
            'model = "o9"\n',
        ]);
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
        const exit = ran(at.home, step);

        // Then - still a link, the file behind it written, its mode as it was
        expect([
            exit,
            lstatSync(link).isSymbolicLink(),
            text(target).includes('lore'),
            (statSync(target).mode % 0o1000).toString(8),
        ]).toStrictEqual([0, true, true, '644']);
    });

    // invariant: the one read of the home answers every mark of Spwn's in a folder of skills, whatever their names, and
    // whether `git` and `jq` are where Spwn's own scripts find their programs, each only when it is.
    test.each([
        ['with git and jq', ['cat', 'uname', 'git', 'jq'], [true, true]],
        ['without git', ['cat', 'uname', 'jq'], [false, true]],
        ['with neither', ['cat', 'uname'], [false, false]],
    ])('the home is read %s', async (_what, names, tools) => {
        // Given - two skills Spwn placed for Claude Code, and folders of the programs named
        const at = world();
        for (const name of ['lore', 'old']) {
            mkdirSync(join(at.home, '.claude', 'skills', name), { recursive: true });
            writeFileSync(join(at.home, '.claude', 'skills', name, '.spwn-skill'), `${name}\n`);
        }
        const bin = programs(at.root, names);

        // When - the home is read for the marks of Claude Code's folder and its configuration
        const { name, run } = shell(at.home, bin);
        const machine = {
            name,
            run: async (context: Context, ...words: string[]) =>
                await run(context, ...finding(words, bin)),
        };
        const home = await homeOf(background(), machine, [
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
