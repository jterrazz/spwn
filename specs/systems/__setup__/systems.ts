import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { Machine } from './machine.ts';
import { State } from './program.ts';
import type { Disk, Model } from './program.ts';
import { model as aptGet } from './programs/apt-get/model.ts';
import { model as brew } from './programs/brew/model.ts';
import { model as caffeinate } from './programs/caffeinate/model.ts';
import { model as cat } from './programs/cat/model.ts';
import { model as curl } from './programs/curl/model.ts';
import { model as date } from './programs/date/model.ts';
import { model as defaults } from './programs/defaults/model.ts';
import { model as df } from './programs/df/model.ts';
import { model as dpkgQuery } from './programs/dpkg-query/model.ts';
import { model as du } from './programs/du/model.ts';
import { model as getent } from './programs/getent/model.ts';
import { model as gh } from './programs/gh/model.ts';
import { model as git } from './programs/git/model.ts';
import { model as id } from './programs/id/model.ts';
import { model as ioreg } from './programs/ioreg/model.ts';
import { model as launchctl } from './programs/launchctl/model.ts';
import { model as lsof } from './programs/lsof/model.ts';
import { model as mkdir } from './programs/mkdir/model.ts';
import { model as nc } from './programs/nc/model.ts';
import { model as netstat } from './programs/netstat/model.ts';
import { model as npm } from './programs/npm/model.ts';
import { model as nproc } from './programs/nproc/model.ts';
import { model as pmset } from './programs/pmset/model.ts';
import { model as printenv } from './programs/printenv/model.ts';
import { model as rm } from './programs/rm/model.ts';
import { model as ss } from './programs/ss/model.ts';
import { model as stat } from './programs/stat/model.ts';
import { model as sysctl } from './programs/sysctl/model.ts';
import { model as systemctl } from './programs/systemctl/model.ts';
import { model as tailscale } from './programs/tailscale/model.ts';
import { model as tart } from './programs/tart/model.ts';
import { model as truth } from './programs/true/model.ts';
import { model as uname } from './programs/uname/model.ts';
import { RefusedError } from './refused.ts';
import type { Held } from './refused.ts';

// value: the models of the programs spwn runs on a machine, one line each; a model never names another.

const modelled: readonly Model[] = [
    aptGet(),
    brew(),
    caffeinate(),
    cat(),
    curl(),
    date(),
    defaults(),
    df(),
    dpkgQuery(),
    du(),
    getent(),
    gh(),
    git(),
    id(),
    ioreg(),
    launchctl(),
    lsof(),
    mkdir(),
    nc(),
    netstat(),
    npm(),
    nproc(),
    pmset(),
    printenv(),
    rm(),
    ss(),
    stat(),
    sysctl(),
    systemctl(),
    tailscale(),
    tart(),
    truth(),
    uname(),
];

const user = 'admin';

// value: the disk the root of a fresh machine is on, of either system, so that a case of `df` reads one line.

const root: Disk = { size: 31_025_332_224, used: 4_978_831_360 };

const now = '2026-11-30T14:02:00Z';

// value: one system a machine runs, as a proof sees it: its name, its programs, the state a fresh machine of it starts
// from, the programs a proof made up for it, and the attestation its answers are held to.

export class System {
    attestation: Held | undefined;
    capabilities: string[];
    ground: State;
    readonly name: string;
    own: Model[] = [];

    constructor(named: string, capabilities: string[], ground: State) {
        this.name = named;
        this.capabilities = capabilities;
        this.ground = ground;
    }

    // invariant: a program a proof makes up is a model it declares in its own folder; the system has it beside its
    // own, and it never stands for a program modelled here.

    with(...own: Model[]): System {
        const next = this.copy();
        next.own = [...this.own, ...own];
        next.capabilities = [...this.capabilities, ...own.map((made) => made.program)];
        return next;
    }

    attestedBy(attestation: Held): System {
        const next = this.copy();
        next.attestation = attestation;
        return next;
    }

    model(program: string): undefined | { readonly made: boolean; readonly model: Model } {
        const kit = modelled.find((found) => found.program === program);
        const made = this.own.find((found) => found.program === program);
        if (made !== undefined && kit !== undefined) {
            throw new RefusedError(
                `\`${program}\` is modelled by specs/systems: a proof models only a program it makes up`,
            );
        }
        if (made !== undefined) {
            return { made: true, model: made };
        }
        return kit === undefined ? undefined : { made: false, model: kit };
    }

    models(): readonly Model[] {
        return [...modelled, ...this.own];
    }

    has(needs: readonly string[]): boolean {
        return needs.every((need) => this.capabilities.includes(need));
    }

    runs(program: string, kernel: string): boolean {
        return (
            this.has([program]) &&
            (kernel === '' || kernel.toLowerCase() === this.ground.hardware.kernel.toLowerCase())
        );
    }

    boot(ground: Readonly<Record<string, string>> = {}): Machine {
        return new Machine(this, this.laid(ground), true);
    }

    // value: a machine held to no attestation: the one the checks of the cases run, since what is attested is read
    // from them.

    bootUnheld(ground: Readonly<Record<string, string>> = {}): Machine {
        return new Machine(this, this.laid(ground), false);
    }

    private laid(ground: Readonly<Record<string, string>>): State {
        const state = this.ground.clone();
        for (const [file, content] of Object.entries(ground)) {
            state.files[`${this.ground.home}/${file}`] = content;
        }
        return state;
    }

    private copy(): System {
        const next = new System(this.name, [...this.capabilities], this.ground.clone());
        next.own = [...this.own];
        next.attestation = this.attestation;
        return next;
    }
}

// value: Ubuntu with Tailscale from its own archive, signed in to no tailnet; its user runs as root by `sudo -n`; it
// knows root; it holds git, which its archive holds newer, and Tailscale; ssh and tailscaled run; Linux on two
// processors, 4 GB of memory of which 3 are free; it wrote 2 GiB and received 700 MiB.

export function ubuntu(): System {
    return new System(
        'ubuntu-24.04',
        [
            'apt-get',
            'cat',
            'curl',
            'date',
            'df',
            'dpkg-query',
            'du',
            'getent',
            'gh',
            'git',
            'mkdir',
            'nc',
            'npm',
            'nproc',
            'printenv',
            'rm',
            'ss',
            'stat',
            'sudo',
            'systemctl',
            'tailscale',
            'true',
            'uname',
        ],
        new State({
            hardware: {
                data: { size: 0, used: 0 },
                kernel: 'Linux',
                load: [0.52, 0.58, 0.59],
                memory: { available: 3_221_225_472, total: 4_118_327_296 },
                processors: 2,
                received: 734_003_200,
                root,
                written: 2_147_483_648,
            },
            home: `/home/${user}`,
            modes: { '/etc/passwd': 0o644 },
            moment: now,
            owners: { '/etc/passwd': 'root' },
            packages: { git: '1:2.43.0-1ubuntu7.3', tailscale: '1.104.7' },
            services: {
                ssh: { activity: 'active', startup: 'disabled' },
                tailscaled: { activity: 'active', startup: 'enabled' },
            },
            upgradable: ['git'],
            users: [{ home: '/root', name: 'root', shell: '/bin/bash', uid: 0 }],
            workdir: `/home/${user}`,
        }),
    );
}

// value: macOS, which logs its user (501) in at its start, with Homebrew and Tailscale serving nothing; a Mac's kernel
// on eight processors, 16 GB of memory of which 2 are free, its data on a volume of 12 GiB used; it wrote 8 GiB and
// received 1 GiB; no battery, and no job of its user's.

export function macOS(): System {
    return new System(
        'macos',
        [
            'brew',
            'caffeinate',
            'curl',
            'date',
            'defaults',
            'df',
            'du',
            'gh',
            'git',
            'id',
            'ioreg',
            'launchctl',
            'lsof',
            'mkdir',
            'netstat',
            'npm',
            'pmset',
            'printenv',
            'rm',
            'sysctl',
            'tailscale',
            'tart',
            'true',
            'uname',
        ],
        new State({
            hardware: {
                data: { size: root.size, used: 12_884_901_888 },
                kernel: 'Darwin',
                load: [1.62, 1.83, 1.98],
                memory: { available: 2_147_483_648, total: 17_179_869_184 },
                processors: 8,
                received: 1_073_741_824,
                root,
                written: 8_589_934_592,
            },
            home: `/Users/${user}`,
            loginUser: user,
            moment: now,
            uid: 501,
            workdir: `/Users/${user}`,
        }),
    );
}

export function all(): System[] {
    return [ubuntu(), macOS()];
}

export function models(): Model[] {
    return [...modelled];
}

export const kitFolder = join(import.meta.dir, '..');

function folder(at: string): boolean {
    try {
        return statSync(at).isDirectory();
    } catch {
        return false;
    }
}

function filesUnder(at: string, prefix: string): Record<string, string> {
    const files: Record<string, string> = {};
    for (const entry of readdirSync(at, { withFileTypes: true })) {
        const path = join(at, entry.name);
        Object.assign(
            files,
            entry.isDirectory()
                ? filesUnder(path, `${prefix}${entry.name}/`)
                : { [`${prefix}${entry.name}`]: readFileSync(path, 'utf8') },
        );
    }
    return files;
}

// value: every ground a case lays, named by its program and its folder under the `__fixtures__/` of the cases, as
// `git/signed`, each file by its path under the home.

export function grounds(): Record<string, Record<string, string>> {
    const found: Record<string, Record<string, string>> = {};
    const programs = join(kitFolder, 'programs');
    for (const program of readdirSync(programs).toSorted()) {
        const fixtures = join(programs, program, 'cases', '__fixtures__');
        for (const ground of folder(fixtures) ? readdirSync(fixtures).toSorted() : []) {
            found[`${program}/${ground}`] = filesUnder(join(fixtures, ground), '');
        }
    }
    return found;
}
