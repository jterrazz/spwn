// invariant: mise writes the tools it installs for Spwn into one file of its own, `conf.d/spwn.toml` in mise's global
// folder of configuration, which mise reads as a global file beside the owner's (`mise config ls` lists it, mise
// 2026.12.5 on a bench, 2026-12-13), and never into his `config.toml` there: the owner's file stays his, Spwn's file
// is Spwn's whole, and what it pins is what Spwn asked of mise (RECONCILED U3). That folder is the one mise itself
// names (`mise doctor --json`, its `dirs.config`), so `MISE_CONFIG_DIR` and every other way mise is told where it lives
// are honoured, and a mise that names none installs nothing.
export const managedFile = 'conf.d/spwn.toml';

// invariant: a mise the shell does not find, and one that cannot read a file of its own, are each said as they are, the
// second with the file and the place mise names; mise answers nothing at all then (mise 2026.12.14).
export const found = [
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

// value: a tool and the version a file pins it to, as a plan asks mise for it: `node@22`; the tool alone otherwise.
export const pinned = /^(?<tool>.+)@(?<version>[^@/]+)$/u;

// value: the tool a name asked of mise names, without the version a file pinned it to.
export function toolOf(name: string): string {
    return pinned.exec(name)?.groups?.tool ?? name;
}
