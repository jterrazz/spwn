import type { Ran } from '../../../../../extension/machine.ts';

// value: what `mise latest` resolves a tool to: `22.24.0` for `node@22`, as on a bench (2026-12-13), else 24.1.0.
function latest(spec: string): string {
    return spec.endsWith('@22') ? '22.24.0' : '24.1.0';
}

// value: who asks mise for a version: Spwn's own file, the owner's `config.toml` (`his`), or no file mise reads from the
// root (`other`), as one a project asks for or one installed by hand.
type Whose = 'his' | 'other' | 'spwn';
type Tools = ReadonlyMap<string, readonly (readonly [string, Whose])[]>;

function whose(mark: string | undefined): Whose {
    return mark === 'his' || mark === 'other' ? mark : 'spwn';
}

// value: the versions of each tool the machine holds by mise, `mise:<tool>@<version>` installed by Spwn's own file,
// `mise-his:<tool>@<version>` pinned by the owner's own `config.toml` and `mise-other:<tool>@<version>` by neither, by
// tool, in the order they came.
function byTool(held: ReadonlySet<string>): Tools {
    const tools = new Map<string, (readonly [string, Whose])[]>();
    for (const one of held) {
        const read = /^mise(?:-(?<by>his|other))?:(?<tool>.+)@(?<version>[^@]+)$/u.exec(
            one,
        )?.groups;
        if (read?.tool !== undefined && read.version !== undefined) {
            const versions = tools.get(read.tool) ?? [];
            tools.set(read.tool, [...versions, [read.version, whose(read.by)]]);
        }
    }
    return tools;
}

// value: Spwn's own file of mise as `mise use --path` writes it: each tool at the last version Spwn asked of it.
function spwnFile(tools: Tools): string {
    const pins = [...tools].flatMap(([tool, versions]) => {
        const ours = versions.findLast(([, by]) => by === 'spwn');
        const key = /^[\w-]+$/u.test(tool) ? tool : `"${tool}"`;
        return ours === undefined ? [] : [`${key} = "${ours[0]}"\n`];
    });
    return pins.length === 0 ? '' : `[tools]\n${pins.join('')}`;
}

// value: what `mise ls --json` prints of the versions it holds, as mise 2026.12.5 printed it on a bench (2026-12-14):
// the version mise runs, the one the owner's own `config.toml` pins where it pins the tool, else the one Spwn's file
// pins, with its `source` file and `active`; every other version installed with no `source` and not active, Spwn's
// own version included where the owner's file wins.
function listed(tools: Tools): string {
    const printed: Record<string, unknown[]> = {};
    for (const [tool, versions] of tools) {
        const active =
            versions.find(([, by]) => by === 'his') ?? versions.findLast(([, by]) => by === 'spwn');
        printed[tool] = versions.map(([version, by]) => {
            const file = by === 'his' ? 'config.toml' : 'conf.d/spwn.toml';
            return active?.[0] === version && active[1] === by
                ? {
                      version,
                      requested_version: version,
                      source: { type: 'mise.toml', path: `/home/admin/.config/mise/${file}` },
                      installed: true,
                      active: true,
                  }
                : { version, installed: true, active: false };
        });
    }
    return `${JSON.stringify(printed)}\n`;
}

// value: how Spwn finds mise's folder of configuration, first in each of its shells that read or write its own file.
const found = String.raw`d=$(mise -C / doctor --json 2>/dev/null | /usr/bin/sed -n 's/^ *"config": "\([^"]*\)".*/\1/p'); [ -n "$d" ] || { command -v mise >/dev/null 2>&1 || { echo "the shell finds no mise on the machine" >&2; exit 127; }; w=$(mise -C / doctor --json 2>&1 >/dev/null | /usr/bin/sed -n '/\.toml/{s/^[^~/]*//;s/]$//;p;q;}'); [ -z "$w" ] || w=": $w"; echo "mise could not read its configuration$w" >&2; exit 1; }`;

// value: the words of Spwn's step that asks mise to install a tool into its own file.
const using = `${found}; mise -C / --yes use --path "$d/conf.d/spwn.toml" "$1" || exit $?\n`;

// value: the words of Spwn's read of what mise holds: its own file, a line, then every version mise lists.
const reading = `${found}; /bin/cat "$d/conf.d/spwn.toml" 2>/dev/null; echo '%% mise ls --json'; exec mise -C / ls --json`;

// value: what mise answers once it is on the machine: its version, the version it resolves a tool to, Spwn's read of its
// own file and of every version mise holds, and an install into Spwn's own file, which puts the tool on it at the version asked; with no mise, a shell
// finds no program `mise`.
export function miseAnswers(held: Set<string>, argv: readonly string[]): Ran | undefined {
    const [program, flag, body = ''] = argv;
    const words = program === '/bin/sh' && flag === '-c' ? body : '';
    const used = words.startsWith(using);
    const moved = words.startsWith('t=$1; ');
    const read = words === reading;
    const looked = words.startsWith('s=$(mise -C / doctor --json ');
    if (program !== 'mise' && ![used, moved, read, looked].includes(true)) {
        return undefined;
    }
    return looked ? linksOf(held, argv.slice(4)) : miseHeld(held, argv, { moved, read, used });
}

// value: what mise answers of its own words and of Spwn's steps, by what the machine holds of it.
function miseHeld(
    held: Set<string>,
    argv: readonly string[],
    { moved, read, used }: { moved: boolean; read: boolean; used: boolean },
): Ran {
    const [program] = argv;
    if (!held.has('mise')) {
        return program === 'mise'
            ? { exit: 127, output: 'mise: command not found\n' }
            : { errors: 'the shell finds no mise on the machine\n', exit: 127, output: '' };
    }
    if (program !== 'mise' && held.has('mise-broken')) {
        const why = '~/.config/mise/config.toml: TOML parse error at line 1, column 7';
        const errors = `mise could not read its configuration: ${why}\n`;
        return { errors, exit: 1, output: '' };
    }
    if (read) {
        const tools = byTool(held);
        return { exit: 0, output: `${spwnFile(tools)}%% mise ls --json\n${listed(tools)}` };
    }
    return moved ? pinnedAnew(held, argv) : asked(held, argv, used);
}

// value: what Spwn's look at the links of mise's commands prints: a name another file has (`taken:<name>`), and a tool of
// Spwn's file whose commands have no link (`mise-unlinked:<tool>`).
function linksOf(held: ReadonlySet<string>, words: readonly string[]): Ran {
    const at = words.indexOf('--');
    const taken = words.slice(0, at).filter((name) => held.has(`taken:${name}`));
    const missing = words.slice(at + 1).filter((tool) => held.has(`mise-unlinked:${tool}`));
    const lines = [
        ...taken.map((one) => `taken ${one}\n`),
        ...missing.map((one) => `missing ${one}\n`),
    ];
    return { exit: 0, output: lines.join('') };
}

// value: how the step that updates a tool finds the version it replaces in what mise prints, a field and its value a line.
const tidying = String.raw`grep -qF "\"version\": \"$v\""`;

// value: the other versions of a tool taken out with no version named, which mise removes with it.
function prunedWhole(held: Set<string>, tool: string, body: string): void {
    const others = [...held].filter((one) => one.startsWith(`mise-other:${tool}@`));
    for (const one of / unuse [^\n]*"\$t@\$v"/u.test(body) ? [] : others) {
        held.delete(one);
    }
}

// value: what Spwn's steps that update and remove a tool do, as mise 2026.12.14 does in a real Ubuntu: the version its
// file pinned goes, unless another file asks for it (`mise-asks:<tool>@<version>`) or the step says to keep it, and stays
// then with no line of Spwn's. A tool taken out with no version named loses every version no file asks for.
function pinnedAnew(held: Set<string>, argv: readonly string[]): Ran {
    const [body = '', , tool = '', version] = argv.slice(2);
    const old = [...held].findLast((one) => one.startsWith(`mise:${tool}@`));
    held.delete(`mise-unlinked:${tool}`);
    if (!/ (?:use|unuse(?: --no-prune)?) --path /u.test(body)) {
        return { exit: 0, output: '' };
    }
    const removes = / unuse (?:--no-prune )?--path /u.test(body);
    if (old === undefined && removes) {
        return { exit: Number(!body.includes('|| { exit 0; }')), output: '' };
    }
    if (removes) {
        prunedWhole(held, tool, body);
    }
    repinned(held, { body, next: removes ? undefined : `mise:${tool}@${version ?? ''}`, old });
    return { exit: 0, output: '' };
}

// value: the version of a tool a step moves to takes the place of the old one.
function repinned(
    held: Set<string>,
    { body, next, old }: { body: string; next: string | undefined; old: string | undefined },
): void {
    if (old !== undefined && old !== next) {
        const spec = old.slice('mise:'.length);
        held.delete(old);
        if (stays(held, spec, body)) {
            held.add(`mise-other:${spec}`);
        }
    }
    if (next !== undefined) {
        held.add(next);
    }
}

// value: whether the version a step moves away from stays: another file asks for it, or the step never tidies it. A tool
// tidied with no version named has two, the old and the new, and mise then refuses and removes none.
function stays(held: ReadonlySet<string>, spec: string, body: string): boolean {
    const tidies =
        body.includes(' unuse --path ') ||
        (body.includes(tidying) && body.includes(' uninstall "$t@$v"'));
    return !tidies || held.has(`mise-asks:${spec}`);
}

// value: a tool pinned at a version in Spwn's file: the version pinned before stays on the machine, asked by no file.
function pinnedAt(held: Set<string>, spec: string): Ran {
    const tool = `mise:${spec.slice(0, spec.lastIndexOf('@') + 1)}`;
    const next = `mise:${spec}`;
    for (const one of [...held].filter((each) => each.startsWith(tool) && each !== next)) {
        held.delete(one);
        held.add(one.replace('mise:', 'mise-other:'));
    }
    held.delete(`mise-other:${spec}`);
    if (!held.has(next)) {
        held.add(next);
    }
    return { exit: 0, output: '' };
}

// value: what a mise on the machine answers of the words given, `used` when they are Spwn's step that installs.
function asked(held: Set<string>, argv: readonly string[], used: boolean): Ran {
    const line = argv.join(' ');
    if (line === 'mise --version') {
        return { exit: 0, output: '2026.12.5 linux-arm64 (2026-12-07)\n' };
    }
    const resolved = /^mise -C \/ latest (?<spec>\S+)$/u.exec(line)?.groups?.spec;
    if (resolved !== undefined && held.has('mise-offline')) {
        const errors = 'mise WARN  HTTP GET failed (transient): error sending request\n';
        return { errors, exit: 0, output: '' };
    }
    if (resolved !== undefined) {
        return { exit: 0, output: `${latest(resolved)}\n` };
    }
    const spec = used ? (argv[4] ?? '') : '';
    return spec.includes('@') ? pinnedAt(held, spec) : { exit: 1, output: '' };
}

// value: what macOS's `installer` does, run by Spwn's one admin step of an installer package: it installs what the
// address serves (Homebrew's puts `brew` on the machine); an address that serves nothing fails the fetch, and the
// step with it, before `installer` runs. The packages the machine's network serves are given by `served`.
export function pkgAnswers(
    held: Set<string>,
    served: ReadonlySet<string>,
    argv: readonly string[],
): Ran | undefined {
    const [program, flag, body = '', , url = ''] = argv;
    if (program !== '/bin/sh' || flag !== '-c' || !body.includes('/usr/sbin/installer -pkg')) {
        return undefined;
    }
    if (!served.has(url)) {
        return { exit: 22, output: 'curl: (22) The requested URL returned error: 404\n' };
    }
    held.add(`pkg:${url}`);
    if (url.endsWith('/Homebrew.pkg')) {
        held.add('brew');
    }
    return { exit: 0, output: '' };
}
