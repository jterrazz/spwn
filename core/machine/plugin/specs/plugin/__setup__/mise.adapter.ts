import type { Ran } from '../../../../../extension/machine.ts';

// value: what `mise latest` resolves a tool to: `22.24.0` for `node@22`, as on a bench (2026-12-13), else 24.1.0.
function latest(spec: string): string {
    return spec.endsWith('@22') ? '22.24.0' : '24.1.0';
}

// value: the versions of each tool the machine holds by mise, `mise:<tool>@<version>` installed by Spwn's own file and
// `mise-his:<tool>@<version>` pinned by the owner's own `config.toml`, by tool, in the order they came.
function byTool(
    held: ReadonlySet<string>,
): ReadonlyMap<string, readonly (readonly [string, boolean])[]> {
    const tools = new Map<string, (readonly [string, boolean])[]>();
    for (const one of held) {
        const read = /^mise(?<his>-his)?:(?<tool>.+)@(?<version>[^@]+)$/u.exec(one)?.groups;
        if (read?.tool !== undefined && read.version !== undefined) {
            tools.set(read.tool, [
                ...(tools.get(read.tool) ?? []),
                [read.version, read.his !== undefined],
            ]);
        }
    }
    return tools;
}

// value: Spwn's own file of mise as `mise use --path` writes it: each tool at the last version Spwn asked of it.
function spwnFile(tools: ReadonlyMap<string, readonly (readonly [string, boolean])[]>): string {
    const pins = [...tools].flatMap(([tool, versions]) => {
        const ours = versions.findLast(([, his]) => !his);
        const key = /^[\w-]+$/u.test(tool) ? tool : `"${tool}"`;
        return ours === undefined ? [] : [`${key} = "${ours[0]}"\n`];
    });
    return pins.length === 0 ? '' : `[tools]\n${pins.join('')}`;
}

// value: what `mise ls --json` prints of the versions it holds, as mise 2026.12.5 printed it on a bench (2026-12-14):
// the version mise runs, the one the owner's own `config.toml` pins where it pins the tool, else the one Spwn's file
// pins, with its `source` file and `active`; every other version installed with no `source` and not active, Spwn's
// own version included where the owner's file wins.
function listed(tools: ReadonlyMap<string, readonly (readonly [string, boolean])[]>): string {
    const printed: Record<string, unknown[]> = {};
    for (const [tool, versions] of tools) {
        const active = versions.find(([, his]) => his) ?? versions.findLast(([, his]) => !his);
        printed[tool] = versions.map(([version, his]) => {
            const file = his ? 'config.toml' : 'conf.d/spwn.toml';
            return active?.[0] === version && active[1] === his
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
const found = String.raw`d=$(mise -C / doctor --json 2>/dev/null | /usr/bin/sed -n 's/^ *"config": "\([^"]*\)".*/\1/p'); [ -n "$d" ] || { echo "mise names no folder of its configuration" >&2; exit 1; }`;

// value: the words of Spwn's step that asks mise to install a tool into its own file.
const using = `${found}; exec mise -C / --yes use --path "$d/conf.d/spwn.toml" "$1"`;

// value: the words of Spwn's read of what mise holds: its own file, a line, then every version mise lists.
const reading = `${found}; /bin/cat "$d/conf.d/spwn.toml" 2>/dev/null; echo '%% mise ls --json'; exec mise -C / ls --json`;

// value: what mise answers once it is on the machine: its version, the version it resolves a tool to, Spwn's read of its
// own file and of every version mise holds, and an install into Spwn's own file, which puts the tool on it at the version asked; with no mise, a shell
// finds no program `mise`.
export function miseAnswers(held: Set<string>, argv: readonly string[]): Ran | undefined {
    const shell = argv[0] === '/bin/sh' && argv[1] === '-c';
    const used = shell && argv[2] === using;
    const read = shell && argv[2] === reading;
    if (argv[0] !== 'mise' && !used && !read) {
        return undefined;
    }
    if (!held.has('mise')) {
        return { exit: 127, output: 'mise: command not found\n' };
    }
    if (read) {
        const tools = byTool(held);
        return { exit: 0, output: `${spwnFile(tools)}%% mise ls --json\n${listed(tools)}` };
    }
    return asked(held, argv, used);
}

// value: what a mise on the machine answers of the words given, `used` when they are Spwn's step that installs.
function asked(held: Set<string>, argv: readonly string[], used: boolean): Ran {
    const line = argv.join(' ');
    if (line === 'mise --version') {
        return { exit: 0, output: '2026.12.5 linux-arm64 (2026-12-07)\n' };
    }
    const resolved = /^mise -C \/ latest (?<spec>\S+)$/u.exec(line)?.groups?.spec;
    if (resolved !== undefined) {
        return { exit: 0, output: `${latest(resolved)}\n` };
    }
    const spec = used ? (argv[4] ?? '') : '';
    if (spec.includes('@')) {
        held.add(`mise:${spec}`);
        return { exit: 0, output: '' };
    }
    return { exit: 1, output: '' };
}

// value: the words by which the store's `@spwn/mise` writes mise where the user's PATH finds it, once its pinned
// archive passed its sum: a script that holds them puts mise on the machine.
export const misePlaced = '"$HOME/.local/bin/mise"';

// value: what macOS's `installer` does, run by Spwn's one admin step of an installer package: given the sum its
// address serves, it installs the package (Homebrew's puts `brew` on the machine); given another, the step refuses
// before `installer` runs. The packages the machine's network serves, by their address, are given by `served`.
export function pkgAnswers(
    held: Set<string>,
    served: ReadonlyMap<string, string>,
    argv: readonly string[],
): Ran | undefined {
    const [program, flag, body = '', , url = '', sum = ''] = argv;
    if (program !== '/bin/sh' || flag !== '-c' || !body.includes('/usr/sbin/installer -pkg')) {
        return undefined;
    }
    if (served.get(url) !== sum) {
        return { exit: 1, output: 'the package fetched is not the one its sum pins\n' };
    }
    held.add(`pkg:${url}`);
    if (url.endsWith('/Homebrew.pkg')) {
        held.add('brew');
    }
    return { exit: 0, output: '' };
}
