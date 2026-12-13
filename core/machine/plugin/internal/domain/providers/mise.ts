import { writes } from '../../../../../kernel/step/step.ts';
import type { Step } from '../../../../../kernel/step/step.ts';
import type { Provider } from '../../../contract/provider.ts';
import { exactly, held, printed, text } from './read.ts';

// invariant: mise writes the tools it installs for Spwn into one file of its own, `conf.d/spwn.toml` in mise's global
// folder of configuration, which mise reads as a global file beside the owner's (`mise config ls` lists it, mise
// 2026.12.5 on a bench, 2026-12-13), and never into his `config.toml` there: the owner's file stays his, Spwn's file
// is Spwn's whole, and what it pins is what Spwn asked of mise (RECONCILED U3). That folder is the one mise itself
// names (`mise doctor --json`, its `dirs.config`), so `MISE_CONFIG_DIR` and every other way mise is told where it lives
// are honoured, and a mise that names none installs nothing.
export const managedFile = 'conf.d/spwn.toml';

const found = [
    String.raw`d=$(mise -C / doctor --json 2>/dev/null | /usr/bin/sed -n 's/^ *"config": "\([^"]*\)".*/\1/p')`,
    '[ -n "$d" ] || { echo "mise names no folder of its configuration" >&2; exit 1; }',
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

// value: whether one version mise lists comes from Spwn's own file of mise.
function ours(version: unknown): boolean {
    const source = held(Reflect.get(held(version) ?? {}, 'source'));
    return text(source, 'path').endsWith(`/${managedFile}`);
}

// value: the tools Spwn's own file of mise pins and mise holds installed, as `mise ls --installed --json` prints them:
// each `tool@version` for every version of it that file pins, the tool by the name it was asked by; a version installed
// by another file, the owner's own, is his, not one Spwn installed.
function tools(output: string): readonly string[] {
    const listed = printed(output) ?? {};
    return Object.keys(listed).flatMap((tool) => {
        const versions: unknown = Reflect.get(listed, tool);
        return Array.isArray(versions)
            ? versions
                  .filter(ours)
                  .map((one) => text(held(one), 'version'))
                  .filter((version) => version !== '')
                  .map((version) => `${tool}@${version}`)
            : [];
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

// value: mise, which installs a language or a tool of its registry into the user's home at the very version it is
// asked, the version a file pins (`via: mise`, `version`) resolved to one exact version by mise itself before the plan
// is shown, and pins it in Spwn's own file of mise. It keeps no install record: what Spwn installed is what its own
// file pins, as mise lists it.
export const mise: Provider = {
    can: { batch: false, behind: true, root: 'never', versions: 'exact' },
    detect: ['mise', '--version'],
    exact: { asks: (name) => [...rooted, 'latest', name], holds },
    globals: {
        asks: [...rooted, 'ls', '--installed', '--json'],
        meets,
        names: tools,
        normal: toolOf,
    },
    install: ({ pkg, plugin, version: at }) =>
        using(`install ${exactly(pkg, at)} with mise for ${plugin}`, `${toolOf(pkg)}@${at}`),
    key: 'mise',
    later: (pkg, plugin, checked) => using(`install ${pkg} with mise for ${plugin}${checked}`, pkg),
    one: 'tool',
    rank: 20,
    records: false,
    runs: { os: ['linux', 'macos'] },
    says: 'mise',
    writes: written,
};
