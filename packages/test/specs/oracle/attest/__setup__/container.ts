import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Standing } from '../../../../double/src/asked.ts';
import type { Ask, Marks } from '../../../../double/src/attest.ts';
import type { Ground, Home, Host } from '../../../../double/src/attesting.ts';
import { committed, git, root } from './committed.ts';

// value: the words every container of a real run carries, by which one left behind is found.
export const label = 'spwn.real-run';

const folder = join(import.meta.dir, '../__fixtures__/ubuntu');
const release = 'Ubuntu 24.04';

// value: the longest a container lives, in seconds.
const life = 600;

interface Printed {
    readonly exit: number;
    readonly stderr: string;
    readonly stdout: string;
}

function started(command: readonly string[], stdin = ''): Printed {
    const run = Bun.spawnSync([...command], { cwd: root, stdin: Buffer.from(stdin) });
    return { exit: run.exitCode, stderr: run.stderr.toString(), stdout: run.stdout.toString() };
}

function told(command: readonly string[], stdin = ''): string {
    const { exit, stderr, stdout } = started(command, stdin);
    if (exit !== 0) {
        throw new Error(`${command.slice(0, 3).join(' ')} ended ${String(exit)}: ${stderr}`);
    }
    return stdout.trim();
}

// value: a throwaway Ubuntu of the run's own: `inside` runs a command there as its ordinary user.
export interface Container {
    readonly close: () => void;
    readonly host: Host;
    readonly inside: (
        words: readonly string[],
        given?: {
            readonly env?: readonly string[];
            readonly home?: string;
            readonly stdin?: string;
        },
    ) => Printed;
    readonly name: string;
    readonly standing: (request: string) => Standing;
}

function lay(inside: Container['inside'], home: string, files: Ground['files']): void {
    for (const [file, bytes] of Object.entries(files)) {
        const write = 'umask 002; mkdir -p "$(dirname "$1")" && cat >"$1"';
        const { exit, stderr } = inside(['sh', '-c', write, 'sh', file], { home, stdin: bytes });
        if (exit !== 0) {
            throw new Error(`${file} was not laid: ${stderr}`);
        }
    }
}

function serve(inside: Container['inside'], given: Ground['serve']): void {
    for (const { listening } of given) {
        const words = [listening?.ADDRESS ?? '', listening?.PORT ?? '', listening?.STATUS ?? ''];
        const { exit, stderr } = inside(['python3', '/srv/listen.py', ...words]);
        if (exit !== 0) {
            throw new Error(`no listener at ${words.join(' ')}: ${stderr}`);
        }
    }
}

function homeIn(inside: Container['inside'], ground: Ground): Home {
    const home = inside(['mktemp', '-d', '-p', '/home/guest']).stdout.trim();
    lay(inside, home, ground.files);
    serve(inside, ground.serve);
    const env = ground.env.map((one) => one.replaceAll('$WORKDIR', home));
    const ask: Ask = (program, words, stdin) => {
        const { exit, stderr, stdout } = inside([program, ...words], { env, home, stdin });
        return {
            exit,
            stderr: stderr.replaceAll(home, '$WORKDIR'),
            stdout: stdout.replaceAll(home, '$WORKDIR'),
        };
    };
    return {
        ask,
        remove: () => {
            inside(['pkill', '-f', '/srv/listen.py']);
            inside(['rm', '-rf', home]);
        },
    };
}

function marksOf(inside: Container['inside'], image: string): Marks {
    return {
        at: inside(['date', '-u', '+%Y-%m-%dT%H:%M:%SZ']).stdout.trim(),
        host: 'container',
        image,
        release: inside(['sh', '-c', '. /etc/os-release && echo "$PRETTY_NAME"']).stdout.trim(),
        runner: git(['rev-parse', 'HEAD']),
    };
}

// invariant: the container lives as long as the pipe this process holds to it: however this process ends, `kill -9`
// included, the pipe closes, its one program reads the end, and Docker removes it.
function living(flags: readonly string[], name: string, image: string): () => void {
    const words = [image, 'timeout', String(life), 'cat'];
    const run = Bun.spawn(['docker', 'run', '-i', '--rm', '--name', name, ...flags, ...words], {
        stdio: ['pipe', 'ignore', 'inherit'],
    });
    run.unref();
    for (let tries = 0; started(['docker', 'exec', name, 'true']).exit !== 0; tries += 1) {
        if (tries === 100) {
            throw new Error(`the container ${name} did not start`);
        }
        Bun.sleepSync(100);
    }
    return () => {
        void run.stdin.end();
        started(['docker', 'rm', '-f', name]);
        // value: Docker answers before the container is gone, so its going is waited for, five seconds at most.
        for (let left = 50; left > 0 && started(['docker', 'inspect', name]).exit === 0; left -= 1) {
            Bun.sleepSync(100);
        }
    };
}

// value: the image of the folder's files, named by their sum, so two copies of the tree never build over each other. An
// archive that does not answer is asked three times in all.
function built(): string {
    const sum = new Bun.CryptoHasher('sha256');
    for (const file of readdirSync(folder).toSorted()) {
        sum.update(`${file}\n`).update(readFileSync(join(folder, file)));
    }
    const tag = `spwn-real-run:${sum.digest('hex').slice(0, 12)}`;
    const build = ['docker', 'build', '-q', '-t', tag, folder];
    for (let left = 2; left > 0; left -= 1) {
        if (started(build).exit === 0) {
            return tag;
        }
        Bun.sleepSync(5000);
    }
    told(build);
    return tag;
}

// invariant: the container reaches no network, nothing of its host is mounted in it, and its user is an ordinary one.
export function opened(): Container {
    const name = `spwn-real-run-${String(process.pid)}`;
    const tag = built();
    const limits = ['--network', 'none', '--cpuset-cpus', '0,1', '--pids-limit', '256'];
    const six = ['--sysctl', 'net.ipv6.conf.all.disable_ipv6=0'];
    const close = living(['--init', '--label', label, ...limits, ...six], name, tag);
    const inside: Container['inside'] = (words, given = {}) => {
        const { env = [], home = '/home/guest', stdin } = given;
        const variables = ['LC_ALL=C', `HOME=${home}`, ...env].flatMap((one) => ['-e', one]);
        const as = ['docker', 'exec', '-i', '-u', 'guest', '-w', home];
        return started([...as, ...variables, name, ...words], stdin);
    };
    const image = told(['docker', 'image', 'inspect', '-f', '{{.Id}}', tag]);
    return {
        close,
        host: {
            home: (ground) => homeIn(inside, ground),
            marks: () => marksOf(inside, image),
        },
        inside,
        name,
        standing: (request) => ({
            administrator: inside(['id', '-u']).stdout.trim() === '0',
            committed: committed(),
            has: (program) => inside(['which', program]).exit === 0,
            left: [],
            listens: true,
            made: name,
            marker: undefined,
            request,
            system: marksOf(inside, image).release.startsWith(release) ? 'ubuntu-24.04' : undefined,
        }),
    };
}
