import {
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

export const plugins = join(import.meta.dirname, '../../../../machines/plugins');
const homes: string[] = [];

export const installers = [
    ['browser-shell', ['chromium']],
    ['developer-sample', ['bun', 'gh', 'docker']],
    ['job-agent-browser', ['agent-browser']],
    ['job-ghidra', ['ghidra-headless', 'java', 'javac', 'javap', 'jar']],
    ['job-node', ['node', 'npm']],
    [
        'job-rea',
        [
            'rea',
            'rea-check',
            'rea-source',
            'apktool',
            'kuna',
            'wasm-objdump',
            'wasm-validate',
            'wasm2wat',
            'wat2wasm',
        ],
    ],
    ['job-uv', ['uv', 'uvx']],
    ['job-workspace', ['claude', 'rtk', 'job-check', 'job-sample']],
    ['notebook-sample', ['duckdb', 'jupyter-lab']],
    ['video-sample', ['hyperframes']],
] as const;

export function scriptOf(name: string): string {
    return readFileSync(join(plugins, name, 'scripts/install.sh'), 'utf8');
}

// value: the folder a script installs into, by the name it gives.
export function rootOf(script: string): string {
    return (
        /^root=(?<quote>'?)(?<root>[\w.-]+)\k<quote>$/mu.exec(script)?.groups?.root ??
        'no-versioned-folder'
    );
}

// value: what Linux, the one system of these scripts, lists on a guest with nothing mounted but its disk: a Mac that
// plays them has no such list.
export const nothingMounted = '22 1 0:21 / / rw - ext4 /dev/sda1 rw\n';

const empty = `printf '#!/bin/sh\\nexit 0\\n' >`;

// value: the downloads, archives and package managers a script asks, each laying the files the real one lays.
const doubles: Readonly<Record<string, string>> = {
    curl: `echo asked >> "$(dirname "$0")/../downloads"
while [ "$1" != -o ]; do shift; done
${empty} "$2"`,
    headless_shell: ':',
    make: `test "$3" = -C
test "$4" = tools/ghidra/Ghidra/Features/Decompiler/src/decompile/cpp
${empty} "$4/ghidra_opt"`,
    npm: `while [ "$1" != --prefix ]; do shift; done
mkdir -p "$2/node_modules/.bin"
${empty} "$2/node_modules/.bin/hyperframes"
chmod +x "$2/node_modules/.bin/hyperframes"`,
    sha256sum: 'cat > /dev/null',
    sha512sum: 'cat > /dev/null',
    tar: `while [ "$1" != -C ]; do shift; done
mkdir -p "$2/bin"
case "$2" in
    tools/rea) mkdir -p "$2/scripts"; echo archive > "$2/scripts/rea.mjs"; exit 0 ;;
    tools/source) mkdir -p "$2/docs"; echo manual > "$2/docs/README.md"; echo '{}' > "$2/package.json"; exit 0 ;;
    tools/kuna) tools="kuna LICENSE NOTICE" ;;
    tools/jdk) tools="bin/java bin/javac bin/javap bin/jar" ;;
    tools/wabt) tools="bin/wasm-objdump bin/wasm-validate bin/wasm2wat bin/wat2wasm" ;;
    *) tools="bin/node bin/npm uv uvx rtk duckdb" ;;
esac
cd "$2"
for tool in $tools; do ${empty} "$tool"; done
chmod +x $tools`,
    uname: 'echo aarch64',
    unzip: `if [ "$2" = ghidra.zip ]; then mkdir -p "$4/ghidra_12.2_PUBLIC/Ghidra/Features/Decompiler/src/decompile/cpp"; exit 0; fi
while [ "$1" != -d ]; do shift; done
mkdir -p "$2"
${empty} "$2/bun"
chmod +x "$2/bun"`,
    uv: `test "$UV_PYTHON_PREFERENCE" = only-managed
for last; do :; done
if [ "$1" = venv ]; then
    mkdir -p "$last/bin"
    ${empty} "$last/bin/python"
    chmod +x "$last/bin/python"
else
    while [ "$1" != --python ]; do shift; done
    ${empty} "$(dirname "$2")/jupyter-lab"
    chmod +x "$(dirname "$2")/jupyter-lab"
fi`,
};

// value: the lines that end a script with no warning, as a power cut does, before the command counted by STOP.
const cut = `asked=0
set -T
trap 'asked=$((asked + 1)); if [ "$asked" = "$STOP" ]; then kill -9 $$; fi' DEBUG
`;

export function guest() {
    const home = mkdtempSync(join(tmpdir(), 'job-installer-'));
    homes.push(home);
    const bin = join(home, '.local/bin');
    const share = join(home, '.local/share');
    const stubs = join(home, 'doubles');
    mkdirSync(stubs);
    for (const [name, text] of Object.entries(doubles)) {
        const note = `echo "${name} $HOME \${NODE_OPTIONS-}\${PYTHONPATH-}\${XDG_CONFIG_HOME-}" >> "${stubs}/notes"`;
        writeFileSync(join(stubs, name), `#!/bin/sh\nset -eu\n${note}\n${text}\n`, {
            mode: 0o755,
        });
    }
    // invariant: a simulated power cut must never flush the host's disks. Record the request once the tools are whole.
    writeFileSync(
        join(stubs, 'sync'),
        '#!/bin/sh\nset -eu\ntest -f tools/.whole\ntest "$#" -eq 2\nprintf "%s\\n" "$*" >> "$HOME/flushed"\n',
        { mode: 0o755 },
    );
    const mounts = join(stubs, 'mountinfo');
    writeFileSync(mounts, nothingMounted);
    const env = {
        HOME: home,
        NODE_OPTIONS: '--require=hostile.js',
        PATH: `${bin}:/usr/bin:/bin`,
        PYTHONPATH: home,
        XDG_CONFIG_HOME: join(home, '.config'),
    };
    // value: the script with the doubles in the first folder of the system it looks in, the browser of the administrator
    // among them, and the list of mounts of a guest.
    const doubled = (script: string) =>
        script
            .replace('PATH="/usr/local/bin:', `PATH="${stubs}:`)
            .replace('PATH=/usr/bin:/bin LANG=C', `PATH=${stubs}:/usr/bin:/bin LANG=C`)
            .replace(/^browser=.*$/mu, `browser=${stubs}/headless_shell`)
            .replaceAll('/proc/self/mountinfo', () => mounts);
    const execute = (script: string) => Bun.spawnSync(['sh', '-c', doubled(script)], { env });
    const run = (script: string) => execute(script).exitCode;
    const lastWord = (script: string) =>
        execute(script).stderr.toString().trimEnd().split('\n').at(-1) ?? '';
    const stopped = (script: string, at: number) =>
        Bun.spawnSync(['bash', '-c', cut + doubled(script)], { env: { ...env, STOP: String(at) } })
            .exitCode;
    const downloads = () => {
        const log = join(home, 'downloads');
        return existsSync(log) ? readFileSync(log, 'utf8').split('\n').length - 1 : 0;
    };
    // invariant: between cuts, keep the same system programs but leave no files or links from the previous home.
    const reset = () => {
        for (const name of readdirSync(home)) {
            const path = join(home, name);
            if (path !== stubs) {
                rmSync(path, { force: true, recursive: true });
            }
        }
        rmSync(join(stubs, 'notes'), { force: true });
    };
    return { bin, downloads, env, execute, home, lastWord, reset, run, share, stopped };
}

// value: removes every home made since the last call.
export function cleared(): void {
    for (const home of homes.splice(0)) {
        rmSync(home, { force: true, recursive: true });
    }
}
