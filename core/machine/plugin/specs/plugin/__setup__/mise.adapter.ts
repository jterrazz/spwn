import type { Ran } from '../../../../../extension/machine.ts';

// value: what `mise latest` resolves a tool to: `22.24.0` for `node@22`, as on a bench (2026-12-13), else 24.1.0.
function latest(spec: string): string {
    return spec.endsWith('@22') ? '22.24.0' : '24.1.0';
}

// value: what `mise ls --installed --json` prints of the tools the machine holds, each `mise:<tool>@<version>` from
// Spwn's own file, or `mise-his:<tool>@<version>` from the owner's, with the file each version comes from.
function listed(held: ReadonlySet<string>): string {
    const tools: Record<string, unknown[]> = {};
    for (const one of held) {
        const read = /^mise(?<his>-his)?:(?<tool>.+)@(?<version>[^@]+)$/u.exec(one)?.groups;
        if (read?.tool !== undefined) {
            const file =
                read.his === undefined
                    ? '.config/mise/conf.d/spwn.toml'
                    : '.config/mise/config.toml';
            tools[read.tool] = [
                ...(tools[read.tool] ?? []),
                {
                    source: { path: `/home/admin/${file}`, type: 'mise.toml' },
                    version: read.version,
                },
            ];
        }
    }
    return `${JSON.stringify(tools)}\n`;
}

// value: the words of Spwn's step that asks mise to install a tool into its own file.
const using = String.raw`d=$(mise -C / doctor --json 2>/dev/null | /usr/bin/sed -n 's/^ *"config": "\([^"]*\)".*/\1/p'); [ -n "$d" ] || { echo "mise names no folder of its configuration" >&2; exit 1; }; exec mise -C / --yes use --path "$d/conf.d/spwn.toml" "$1"`;

// value: what mise answers once it is on the machine: its version, the version it resolves a tool to, the tools it
// holds, and an install into Spwn's own file, which puts the tool on it at the version asked; with no mise, a shell
// finds no program `mise`.
export function miseAnswers(held: Set<string>, argv: readonly string[]): Ran | undefined {
    const used = argv[0] === '/bin/sh' && argv[1] === '-c' && argv[2] === using;
    if (argv[0] !== 'mise' && !used) {
        return undefined;
    }
    return held.has('mise')
        ? asked(held, argv, used)
        : { exit: 127, output: 'mise: command not found\n' };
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
    if (line === 'mise -C / ls --installed --json') {
        return { exit: 0, output: listed(held) };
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
