import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const plugins = join(import.meta.dirname, '../../../../machines/plugins');
const homes: string[] = [];

export const installers = [
    ['browser-shell', ['chromium']],
    ['developer-sample', ['bun', 'gh', 'docker']],
    ['job-agent-browser', ['agent-browser']],
    ['job-node', ['node', 'npm']],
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
    npm: `while [ "$1" != --prefix ]; do shift; done
mkdir -p "$2/node_modules/.bin"
${empty} "$2/node_modules/.bin/hyperframes"
chmod +x "$2/node_modules/.bin/hyperframes"`,
    sha256sum: 'cat > /dev/null',
    sha512sum: 'cat > /dev/null',
    tar: `while [ "$1" != -C ]; do shift; done
mkdir -p "$2/bin"
for one in bin/node bin/npm uv uvx rtk duckdb; do ${empty} "$2/$one"; chmod +x "$2/$one"; done`,
    uname: 'echo aarch64',
    unzip: `while [ "$1" != -d ]; do shift; done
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
            .replace(/^browser=.*$/mu, `browser=${stubs}/headless_shell`)
            .replaceAll('/proc/self/mountinfo', () => mounts);
    const run = (script: string) => Bun.spawnSync(['sh', '-c', doubled(script)], { env }).exitCode;
    const lastWord = (script: string) =>
        Bun.spawnSync(['sh', '-c', doubled(script)], { env })
            .stderr.toString()
            .trimEnd()
            .split('\n')
            .at(-1) ?? '';
    const stopped = (script: string, at: number) =>
        Bun.spawnSync(['bash', '-c', cut + doubled(script)], { env: { ...env, STOP: String(at) } })
            .exitCode;
    const downloads = () => {
        const log = join(home, 'downloads');
        return existsSync(log) ? readFileSync(log, 'utf8').split('\n').length - 1 : 0;
    };
    return { bin, downloads, env, home, lastWord, run, share, stopped };
}

// value: removes every home made since the last call.
export function cleared(): void {
    for (const home of homes.splice(0)) {
        rmSync(home, { force: true, recursive: true });
    }
}
