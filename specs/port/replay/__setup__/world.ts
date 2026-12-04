import {
    chmodSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

// value: the programs found inside the machines of the recording, as the oracle's `app/specs/story_test.go` lays them
// (`inside`), and the `printenv` its recording adds: a Linux guest of four processors with eight things to run and half
// of its memory free, a disk nearly full, one ssh listener, a constant amount written and received, no `pmset` and no
// `launchctl`, `npm` signed out until its login, `gh` holding a sign-in that no longer works.
const inside: Readonly<Record<string, string>> = {
    cat: `case "$1" in
/proc/loadavg) echo '8.00 4.00 2.00 3/200 4242' ;;
/proc/meminfo) printf 'MemTotal: 8192 kB\\nMemAvailable: 4096 kB\\n' ;;
/proc/diskstats) echo '   8       0 vda 1 0 1 1 1 0 2048 1 0 1 1 0 0 0 0 0 0' ;;
/proc/net/dev) printf 'Inter-|\\n face |\\n  eth0: 4096 1 0 0 0 0 0 0 0 0 0 0 0 0 0 0\\n' ;;
esac
`,
    df: "echo 'Filesystem 1024-blocks Used Available Capacity Mounted on'\necho '/dev/disk1 10485760 9728000 757760 93% /'\n",
    gh: "echo 'HTTP 401: Bad credentials (https://api.github.com/user)' >&2\nexit 1\n",
    git: 'exit 0\n',
    launchctl: "echo 'sh: launchctl: not found' >&2\nexit 127\n",
    nproc: 'echo 4\n',
    npm: `signed="$(dirname "$0")/signed"
case "$1" in
whoami) [ -e "$signed" ] && echo ada@example.com || { echo 'npm error code ENEEDAUTH' >&2; exit 1; } ;;
login) touch "$signed"; echo 1A2B-3C4D ;;
esac
`,
    pmset: "echo 'sh: pmset: not found' >&2\nexit 127\n",
    printenv: 'echo /home/admin\n',
    ss: "echo 'LISTEN 0 4096 0.0.0.0:22 0.0.0.0:*'\n",
    uname: 'echo Linux\n',
};

// value: the project the engine of the recording runs in, by the path of each of its files, as the oracle's recording
// lays it (`recordedFiles`): the project `site`, two agents of one team, the team, a sandbox and a workflow on a clock.
// Only the Agent and OS pages BETA-CUT cut read it, so no line the replay compares to the byte needs it: the engine
// answers them the same from any folder.
const recordedFiles: Readonly<Record<string, string>> = {
    'agents/neo.yaml':
        'kind: agent\nsummary: Keeps the pages of the site.\nteam: core\nharness: claude-code\n',
    'agents/trinity.yaml':
        'kind: agent\nsummary: Reads what neo writes.\nteam: core\nharness: codex\n',
    'sandboxes/lab.yaml': 'kind: sandbox\nagents:\n  - neo\n  - trinity\n',
    'spwn.yaml': 'name: site\nharness: claude-code\n',
    'teams/core.yaml': 'kind: team\ntitle: Core\nsummary: The two who keep the site.\n',
    'workflows/nightly.yaml':
        "kind: workflow\nagent: neo\nmachine: dev\non: {clock: '0 6 * * *'}\ntask: write the report\n",
};

// value: the stand-in of the engine's own `tart` the recording runs, built by the Bun of the proof.
const standIn = join(import.meta.dir, 'tart.ts');

// value: the places of the engine in a home, as the oracle's recording lays them: its data, the program and the sum of
// its own `tart`, the folder of its machines and the owner's marker.
const data = '.local/share/spwn-next';
const marker = '.config/spwn-next/own-machines';

function laid(at: string, content: string | Uint8Array, mode: number): void {
    mkdirSync(dirname(at), { mode: 0o700, recursive: true });
    writeFileSync(at, content, { mode });
}

// value: the world of the recording, built once: the home of the engine and the folder of the project it runs in.
export type Recorded = { readonly home: string; readonly project: string };

// invariant: the recording's world is the oracle's (`ownTart` and `seededProject` of `app/specs/recorded_test.go`): a
// home of the proof's own, closed to others, holding the owner's marker and the engine's own `tart`, the recording's
// stand-in built and placed with its sum, an image `base` of Linux beside it and the programs found inside its
// machines; and the project `site` beside the home, each file of it as recorded. The machines are made by the engine.
export function recordedWorld(): Recorded {
    const root = realpathSync(mkdtempSync('/tmp/w'));
    chmodSync(root, 0o700);
    const home = join(root, 'h');
    const project = join(root, 'p');
    mkdirSync(home, { mode: 0o700 });
    const built = join(root, 'tart');
    const build = Bun.spawnSync(
        [process.execPath, 'build', '--compile', standIn, '--outfile', built],
        { stderr: 'pipe', stdout: 'ignore' },
    );
    if (build.exitCode !== 0) {
        throw new Error(`the recording's tart was not built: ${build.stderr.toString()}`);
    }
    const bytes = readFileSync(built);
    const tart = join(home, data, 'tart');
    laid(join(tart, 'tart.app', 'Contents', 'MacOS', 'tart'), bytes, 0o700);
    laid(join(tart, 'tart.sum'), new Bun.CryptoHasher('sha256').update(bytes).digest('hex'), 0o600);
    laid(join(home, data, 'vms', 'vms', 'base', 'config.json'), '{"os":"linux"}', 0o600);
    for (const [name, body] of Object.entries(inside)) {
        laid(join(home, data, 'vms', 'programs', name), body, 0o600);
    }
    laid(join(home, marker), '', 0o600);
    for (const [name, holds] of Object.entries(recordedFiles)) {
        mkdirSync(dirname(join(project, name)), { mode: 0o755, recursive: true });
        writeFileSync(join(project, name), holds, { mode: 0o644 });
    }
    return { home, project };
}
