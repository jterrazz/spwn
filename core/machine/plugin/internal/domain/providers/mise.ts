import type { Ran } from '../../../../../extension/machine.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import type { Step } from '../../../../../kernel/step/step.ts';
import type { Dumped, Pinned, Provider } from '../../../contract/provider.ts';
import { exactly, held, printed, text } from './read.ts';

// invariant: mise writes the tools it installs for Spwn into one file of its own, `conf.d/spwn.toml` in mise's global
// folder of configuration, which mise reads as a global file beside the owner's (`mise config ls` lists it, mise
// 2026.12.5 on a bench, 2026-12-13), and never into his `config.toml` there: the owner's file stays his, Spwn's file
// is Spwn's whole, and what it pins is what Spwn asked of mise (RECONCILED U3). That folder is the one mise itself
// names (`mise doctor --json`, its `dirs.config`), so `MISE_CONFIG_DIR` and every other way mise is told where it lives
// are honoured, and a mise that names none installs nothing.
export const managedFile = 'conf.d/spwn.toml';

// invariant: a mise the shell does not find, and one that cannot read a file of its own, are each said as they are, the
// second with the file and the place mise names; mise answers nothing at all then (mise 2026.12.14).
const found = [
    String.raw`d=$(mise -C / doctor --json 2>/dev/null | /usr/bin/sed -n 's/^ *"config": "\([^"]*\)".*/\1/p')`,
    [
        '[ -n "$d" ] || { command -v mise >/dev/null 2>&1 || { echo "the shell finds no mise on the machine" >&2; exit 127; }',
        String.raw`w=$(mise -C / doctor --json 2>&1 >/dev/null | /usr/bin/sed -n '/\.toml/{s/^[^~/]*//;s/]$//;p;q;}')`,
        '[ -z "$w" ] || w=": $w"',
        'echo "mise could not read its configuration$w" >&2',
        'exit 1',
        '}',
    ].join('; '),
].join('; ');

// value: the version Spwn's own file of mise pins a tool to, a line as `mise use` writes it, in the shell's `v`; none
// when it pins none. The tool is the shell's `t`.
export const pinning = [
    found,
    `f="$d/${managedFile}"`,
    String.raw`v=$(/usr/bin/awk -F ' = ' -v t="$t" '$1 == t || $1 == "\"" t "\"" { gsub(/"/, "", $2); print $2; exit }' "$f" 2>/dev/null) || v=`,
].join('; ');

const written = ['.local/share', '.config'];

// invariant: every read of mise runs from the root of the machine (`-C /`), so a file of mise that the folder a run
// starts in or one above it holds, trusted or not, is never read in place of the owner's global ones: mise refuses
// every read under a folder whose file it does not trust (mise 2026.12.5 on a bench, 2026-12-13).
const rooted = ['mise', '-C', '/'];

// value: a tool and the version a file pins it to, as a plan asks mise for it: `node@22`; the tool alone otherwise.
const pinned = /^(?<tool>.+)@(?<version>[^@/]+)$/u;

// value: the tool a name asked of mise names, without the version a file pinned it to.
export function toolOf(name: string): string {
    return pinned.exec(name)?.groups?.tool ?? name;
}

// value: a version as mise prints the one it resolved: letters, digits and `.+_-`, from a letter or a digit.
const printedVersion = /^[\dA-Za-z][\w.+-]*$/u;

// value: the version mise resolves a tool to, as `mise latest` prints it alone on its last line; none when it printed
// anything else.
function holds(_name: string, output: string): string {
    const lines = output
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '');
    const last = lines.at(-1) ?? '';
    return printedVersion.test(last) ? last : '';
}

// value: the line that parts what the read of mise's globals printed: Spwn's own file of mise above it, as it is
// written, and below it what mise lists of every version a global file asks or the machine holds.
const parting = '%% mise ls --json';

// value: one line of a file of mise under `[tools]` that pins one tool to one version, as `mise use` writes it:
// `node = "22.24.0"`, a tool of a backend quoted, `"aqua:BurntSushi/ripgrep" = "14.1.1"`.
const pinLine = /^\s*(?:"(?<quoted>[^"]+)"|(?<bare>[\w-]+))\s*=\s*"(?<version>[^"]+)"\s*$/u;

// value: the tools a file of mise pins under `[tools]`, each to the version it names.
function pinsOf(file: string): ReadonlyMap<string, string> {
    const pins = new Map<string, string>();
    let under = false;
    for (const line of file.split('\n')) {
        const trimmed = line.trim();
        if (trimmed.startsWith('[')) {
            under = trimmed === '[tools]';
            continue;
        }
        const read = under ? pinLine.exec(line)?.groups : undefined;
        const tool = read?.quoted ?? read?.bare;
        if (tool !== undefined && read?.version !== undefined) {
            pins.set(tool, read.version);
        }
    }
    return pins;
}

// value: what the read of mise's globals printed, parted: Spwn's own file of mise, and the versions mise lists by tool.
function parted(output: string): readonly [ReadonlyMap<string, string>, object] {
    const at = output.indexOf(`${parting}\n`);
    return at === -1
        ? [new Map(), {}]
        : [pinsOf(output.slice(0, at)), printed(output.slice(at + parting.length)) ?? {}];
}

// value: each version mise lists of one tool, as an object.
function versionsOf(listed: object, tool: string): readonly object[] {
    const versions: unknown = Reflect.get(listed, tool);
    return Array.isArray(versions)
        ? versions.map((one) => held(one)).filter((one) => one !== undefined)
        : [];
}

// invariant: what Spwn installed by mise is what Spwn's own file of mise pins, matched against the versions mise holds
// installed: each `tool@version` that file pins and mise holds at that version, or at a version the pin is the start of
// up to a dot. Which file mise reads the version it runs from is never asked: where the owner's own file pins the same
// tool, his wins, and mise then lists Spwn's version installed with no file and not active (mise 2026.12.5 on a bench,
// 2026-12-14), which is still the version Spwn installed. A version installed that Spwn's file does not pin is not one
// Spwn installed.
function tools(output: string): readonly string[] {
    const [pins, listed] = parted(output);
    return [...pins].flatMap(([tool, pin]) =>
        versionsOf(listed, tool)
            .filter((one) => Reflect.get(one, 'installed') === true)
            .map((one) => text(one, 'version'))
            .filter((version) => version === pin || version.startsWith(`${pin}.`))
            .map((version) => `${tool}@${version}`),
    );
}

// value: the tools a global file of mise other than Spwn's own pins, the owner's own, each with the version it asks
// and the file, as mise lists the version it reads from that file: from `source`, which mise names for the one version
// of a tool it runs, so that file's pin is the one that wins.
function theirs(output: string): readonly Pinned[] {
    const [, listed] = parted(output);
    return Object.keys(listed).flatMap((tool) =>
        versionsOf(listed, tool).flatMap((one) => {
            const file = text(held(Reflect.get(one, 'source')), 'path');
            const version = text(one, 'requested_version') || text(one, 'version');
            return file === '' || file.endsWith(`/${managedFile}`)
                ? []
                : [{ file, name: tool, version }];
        }),
    );
}

// value: every tool mise holds installed, whichever file asks for it or none, as `mise ls --json` lists it: one entry a
// tool, at each version it holds, in the order mise lists them.
function installed(output: string): readonly Dumped[] {
    const listed = printed(output) ?? {};
    return Object.keys(listed).flatMap((tool) => {
        const versions = versionsOf(listed, tool)
            .filter((one) => Reflect.get(one, 'installed') === true)
            .map((one) => text(one, 'version'))
            .filter((version) => version !== '');
        return versions.length === 0 ? [] : [{ name: tool, version: versions.join(', ') }];
    });
}

// invariant: a tool Spwn's file holds meets a name a plan asks of mise only at a version that name's pin admits: the
// pin itself, or a version the pin is the start of up to a dot (`22` admits `22.24.0`, never `220.1`); a name with no
// pin is met at any version. A pin moved in a file therefore installs the version it now names.
function meets(listed: string, name: string): boolean {
    if (toolOf(listed) !== toolOf(name)) {
        return false;
    }
    const pin = pinned.exec(name)?.groups?.version;
    const version = pinned.exec(listed)?.groups?.version ?? '';
    return pin === undefined || version === pin || version.startsWith(`${pin}.`);
}

// invariant: mise is asked to install a tool at one version alone, written into Spwn's own file of mise, by the shell
// named from the root, which finds mise's folder where the step runs (plan amendment 204): `mise use --path` that
// file, `tool@version`, never `--global`, which writes the owner's file.
function using(does: string, asked: string): Step {
    return writes(
        does,
        [
            '/bin/sh',
            '-c',
            `${found}; exec ${rooted.join(' ')} --yes use --path "$d/${managedFile}" "$1"`,
            'sh',
            asked,
        ],
        ...written,
    );
}

// invariant: mise installs a version beside the one it replaces. Once the new one is pinned, the old one goes, that very
// version alone and only while mise says that no file it has read asks for it; one that stays never fails the update.
function moving(does: string, tool: string, version: string): Step {
    return writes(
        does,
        [
            '/bin/sh',
            '-c',
            [
                `t=$1; ${pinning}`,
                `${rooted.join(' ')} --yes use --path "$f" "$t@$2" || exit 1`,
                '[ -n "$v" ] && [ "$v" != "$2" ] || exit 0',
                String.raw`${rooted.join(' ')} ls --prunable --json "$t" | /usr/bin/grep -qF "\"version\": \"$v\"" || exit 0`,
                `${rooted.join(' ')} --yes uninstall "$t@$v" || exit 0`,
            ].join('\n'),
            'sh',
            tool,
            version,
        ],
        ...written,
    );
}

// invariant: mise takes a tool out of Spwn's own file at the version pinned there, and removes that version unless a file
// it has read still asks for it. A tool named with no version would lose every version no file asks for, the owner's
// too. A version Spwn did not install stays (`keeps`), and a pin already gone is no failure then (mise 2026.12.14).
function dropping(does: string, tool: string, keeps: boolean): Step {
    const none = `echo "Spwn's file of mise pins no version of $t" >&2; exit 1`;
    const kept = keeps ? '--no-prune ' : '';
    return writes(
        does,
        [
            '/bin/sh',
            '-c',
            [
                `t=$1; ${pinning}`,
                `[ -n "$v" ] || { ${keeps ? 'exit 0' : none}; }`,
                `exec ${rooted.join(' ')} --yes unuse ${kept}--path "$f" "$t@$v"`,
            ].join('\n'),
            'sh',
            tool,
        ],
        ...written,
    );
}

// value: whether mise holds that very version of a tool installed, whichever file asks for it or none.
function there(output: string, name: string, version: string): boolean {
    const [, listed] = parted(output);
    return versionsOf(listed, toolOf(name)).some(
        (one) => Reflect.get(one, 'installed') === true && text(one, 'version') === version,
    );
}

// invariant: mise can end 0 with no version when it could not ask for one, which it says in its warnings: only an
// answer with none of them says that there is no such version (mise 2026.12.14).
function unheard(name: string, { errors = '', exit, output }: Ran): string | undefined {
    if (exit === 127) {
        return 'the shell finds no mise on the machine';
    }
    const cut = holds(name, output) === '' && errors.includes('error sending request');
    return cut ? `mise could not read the versions of ${toolOf(name)}` : undefined;
}

// value: mise, which installs a language or a tool of its registry into the user's home at the very version it is
// asked, the version a file pins (`via: mise`, `version`) resolved to one exact version by mise itself before the plan
// is shown, and pins it in Spwn's own file of mise.
export const mise: Provider = {
    can: { batch: false, behind: true, root: 'never', versions: 'exact' },
    detect: ['mise', '--version'],
    dump: { asks: [...rooted, 'ls', '--json'], holds: installed },
    exact: { asks: (name) => [...rooted, 'latest', name], holds, unheard },
    globals: {
        asks: [
            '/bin/sh',
            '-c',
            `${found}; /bin/cat "$d/${managedFile}" 2>/dev/null; echo '${parting}'; exec ${rooted.join(' ')} ls --json`,
            'mise',
        ],
        meets,
        names: tools,
        normal: toolOf,
        theirs,
        there,
    },
    install: ({ pkg, plugin, version: at }) =>
        using(`install ${exactly(pkg, at)} with mise for ${plugin}`, `${toolOf(pkg)}@${at}`),
    key: 'mise',
    later: (pkg, plugin, checked) => using(`install ${pkg} with mise for ${plugin}${checked}`, pkg),
    one: 'tool',
    rank: 20,
    records: true,
    release: (pkg, plugin) =>
        dropping(
            `stop pinning ${pkg} with mise for ${plugin}, and leave it there`,
            toolOf(pkg),
            true,
        ),
    remove: (pkgs, plugin) =>
        pkgs.map((pkg) => dropping(`remove ${pkg} with mise for ${plugin}`, toolOf(pkg), false)),
    runs: { os: ['linux', 'macos'] },
    says: 'mise',
    update: ({ pkg, plugin, version }) =>
        moving(`update ${exactly(pkg, version)} with mise for ${plugin}`, toolOf(pkg), version),
    writes: written,
};
