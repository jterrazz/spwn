import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { kitAttestation } from './attested.ts';
import type { Attestation } from './attested.ts';
import { asRoot, asUser, match, name, keyed as ordered, State } from './program.ts';
import type { Answer, Caller, Disk, Model } from './program.ts';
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

// value: the models of the programs spwn runs on a machine, one line each: a program is added with its folder and its
// line, and a model never names another.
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

// value: a run a fake system refused: no model answers it, no claim covers it, or no real run attested it and no line
// declares it. It fails the proof that made it.
export class Refused extends Error {
    override readonly name = 'Refused';
}

// value: the user every new machine has, on both systems.
const user = 'admin';

// value: the disk the root of a fresh machine is on, of either system: 31 GB, of which 5 are used. It is one disk so
// that a case of `df`, which runs on every system that has it, reads one line.
const root: Disk = { size: 31_025_332_224, used: 4_978_831_360 };

// value: the moment the clock of a fresh machine says, of either system.
const now = '2026-11-30T14:02:00Z';

// value: one system a machine runs, as a proof sees it: its name, said only in what it prints, the programs it has,
// the state a fresh machine of it starts from, the programs a proof made up for it, and the attestation its answers
// are held to, the kit's own when it names none.
export class System {
    attestation: Attestation | undefined;
    capabilities: string[];
    ground: State;
    readonly name: string;
    own: Model[] = [];

    constructor(named: string, capabilities: string[], ground: State) {
        this.name = named;
        this.capabilities = capabilities;
        this.ground = ground;
    }

    // invariant: a program a proof makes up is a model of `program` declared in the proof's own folder, through the
    // interface every model here is written with; the system has it beside its own programs, and it never stands for a
    // program modelled here: a run of one is an error that names it.
    with(...own: Model[]): System {
        const next = this.copy();
        next.own = [...this.own, ...own];
        next.capabilities = [...this.capabilities, ...own.map((made) => made.program)];
        return next;
    }

    // value: the system, its answers held to another attestation than the kit's.
    attestedBy(attestation: Attestation): System {
        const next = this.copy();
        next.attestation = attestation;
        return next;
    }

    // value: the model of a program on the system, its own first, and whether a proof made it up; a program a proof
    // made up under the name of one modelled here is an error.
    model(program: string): undefined | { readonly made: boolean; readonly model: Model } {
        const kit = modelled.find((found) => found.program === program);
        const made = this.own.find((found) => found.program === program);
        if (made !== undefined) {
            if (kit !== undefined) {
                throw new Refused(
                    `\`${program}\` is modelled by specs/systems: a proof models only a program it makes up`,
                );
            }
            return { made: true, model: made };
        }
        return kit === undefined ? undefined : { made: false, model: kit };
    }

    // value: whether the system has every program a case or a step needs.
    has(needs: readonly string[]): boolean {
        return needs.every((need) => this.capabilities.includes(need));
    }

    // value: whether the system runs a case of the program: it has the program, and the kernel the case needs, if it
    // names one.
    runs(program: string, kernel: string): boolean {
        return (
            this.has([program]) &&
            (kernel === '' || kernel.toLowerCase() === this.ground.hardware.kernel.toLowerCase())
        );
    }

    // value: a fresh machine of the system, with the files of a ground laid under the home of its user, each by its
    // path there.
    boot(ground: Readonly<Record<string, string>> = {}): Machine {
        return new Machine(this, this.laid(ground), true);
    }

    // value: a fresh machine whose answers are held to no attestation: the one the checks of the cases run, since what
    // is attested is read from them.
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

// value: Ubuntu with Tailscale installed from Tailscale's own archive, signed in to no tailnet, whose `getent` and
// `stat` are GNU's; its user runs as root by `sudo -n`, asked no password; besides its user it knows root, the accounts
// file is root's; of the packages its image holds, git is the one the store installs, and its archive holds a newer
// git; its ssh server runs, started by its socket, and the Tailscale daemon runs and starts with the system. Its kernel
// is Linux, on two processors, lightly loaded, with 4 GB of memory of which 3 are free, its root on the disk of every
// ground; since it started it wrote 2 GiB to its disks, and its network received 700 MiB. Its clock is at the moment
// of every ground.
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

// value: macOS, which logs its user in at its start, with Homebrew and Tailscale, which serves its tailnet nothing. Its
// kernel is a Mac's, on eight processors, with 16 GB of memory of which 2 are free, its root on the disk of every
// ground and its data on a volume of the same disk, 12 GiB of it used; since it started it wrote 8 GiB to its disks,
// and its network received 1 GiB. It is a Mac with no battery, on its power adapter, whose first user is number 501
// and whose job manager holds no job of that user's.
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

// value: every system there is a fake of, in the order a proof runs them.
export function all(): System[] {
    return [ubuntu(), macOS()];
}

// value: a system by its name, for a world on the PATH that wrote the name down.
export function named(system: string): System | undefined {
    return all().find((found) => found.name === system);
}

// value: the models, for the checks that hold them to their cases.
export function models(): Model[] {
    return [...modelled];
}

// value: the folder of the fake systems, where the models' cases and grounds are.
export const kitFolder = join(import.meta.dir, '..');

// value: every ground a case lays, named by its program and its folder under the `__fixtures__/` of the cases, as
// `git/signed`: what a machine already holds, as the real run of that case finds it, each file by its path under the
// home.
export function grounds(): Record<string, Record<string, string>> {
    const found: Record<string, Record<string, string>> = {};
    const programs = join(kitFolder, 'programs');
    for (const program of readdirSync(programs).toSorted()) {
        const fixtures = join(programs, program, 'cases', '__fixtures__');
        if (!exists(fixtures)) {
            continue;
        }
        for (const folder of readdirSync(fixtures).toSorted()) {
            found[`${program}/${folder}`] = filesUnder(join(fixtures, folder), '');
        }
    }
    return found;
}

function exists(folder: string): boolean {
    try {
        return statSync(folder).isDirectory();
    } catch {
        return false;
    }
}

function filesUnder(folder: string, prefix: string): Record<string, string> {
    const files: Record<string, string> = {};
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
        const path = join(folder, entry.name);
        if (entry.isDirectory()) {
            Object.assign(files, filesUnder(path, `${prefix}${entry.name}/`));
        } else {
            files[`${prefix}${entry.name}`] = readFileSync(path, 'utf8');
        }
    }
    return files;
}

// value: an answer a machine gave, and whether a real run attested it on that system.
export interface Given extends Answer {
    readonly attested: boolean;
}

function unproven(argv: readonly string[], system: string): string {
    return `nobody has proven what \`${argv.join(' ')}\` answers on ${system}: add a case`;
}

// value: a set of variables as Go's `%v` prints a map of them: `map[KEY:value ...]`, its keys in order.
function printed(env: Readonly<Record<string, string>>): string {
    return `map[${Object.keys(env)
        .toSorted()
        .map((key) => `${key}:${env[key] ?? ''}`)
        .join(' ')}]`;
}

// value: one fake machine of a system: its state as runs leave it, the claims they answered by, those answered by no
// real run's attestation, those of programs a proof made up, and the runs it refused.
export class Machine {
    readonly declared: string[] = [];
    readonly ran: string[] = [];
    readonly refused: string[] = [];
    state: State;
    readonly system: System;
    readonly unattested: string[] = [];
    readonly #held: boolean;

    constructor(system: System, state: State, held: boolean) {
        this.system = system;
        this.state = state;
        this.#held = held;
    }

    // invariant: a run behind `sudo -n` is the run of its program as root, on a system that has `sudo`; `sudo` that
    // may ask for a password is no run a proof makes, and is unproven.
    run(argv: readonly string[], stdin = ''): Given {
        if (argv[0] === 'sudo') {
            if (!this.system.has(['sudo'])) {
                this.refuse(
                    `${this.system.name} has no sudo: a step runs a program the system has`,
                );
            }
            if (argv.length < 3 || argv[1] !== '-n') {
                this.refuse(unproven(argv, this.system.name));
            }
            return this.answer(asRoot, argv, argv.slice(2), stdin);
        }
        return this.answer(asUser, argv, argv, stdin);
    }

    // invariant: a process a case starts is one its program's model names, started from the state the machine is in; a
    // word no model names, or a state it cannot start from, is an error that names it.
    serve(program: string, word: string, env: Readonly<Record<string, string>>): void {
        const found = this.found(program);
        const process = found?.model.serves?.[word];
        if (process === undefined) {
            this.refuse(`no model of ${program} starts a process called ${word}`);
        }
        const [next, started] = process(this.state.clone(), env);
        if (!started) {
            this.refuse(
                `nobody has proven what ${program} ${word} ${printed(env)} leaves on ${this.system.name}: add a case`,
            );
        }
        this.state = next;
    }

    // value: what each program of the system that reads the machine reads of its state, program by program.
    observe(): Record<string, string[]> {
        const seen: Record<string, string[]> = {};
        for (const found of [...modelled, ...this.system.own]) {
            if (found.observe !== undefined && this.system.has([found.program])) {
                seen[found.program] = found.observe(this.state);
            }
        }
        return seen;
    }

    // invariant: a run the machine refused fails the proof that made it, even when the code under proof caught the
    // refusal: the proof settles its machine at its end.
    settle(): void {
        if (this.refused.length > 0) {
            throw new Refused(
                `a fake system refused ${this.refused.length} run${this.refused.length === 1 ? '' : 's'}: ${this.refused.join('; ')}`,
            );
        }
    }

    // invariant: a run is answered by the one claim of its program's model that matches it and runs as its caller. A
    // program the system does not have, or a run no claim covers, is an error that names it, in the words it was run
    // with: nothing answers what no case has said.
    private answer(
        as: Caller,
        named: readonly string[],
        argv: readonly string[],
        stdin: string,
    ): Given {
        const program = argv[0];
        if (program === undefined) {
            return this.refuse(`an empty run on ${this.system.name}`);
        }
        const found = this.found(program);
        if (found === undefined) {
            return this.refuse(unproven(named, this.system.name));
        }
        if (!this.system.has([program])) {
            return this.refuse(
                `${this.system.name} has no ${program}: a step runs a program the system has`,
            );
        }
        for (const claim of found.model.claims) {
            const words = match(claim, argv.slice(1));
            if (words !== undefined && (claim.as ?? asUser) === as) {
                const [given, next] = claim.answer(this.state, words, stdin);
                if (given.unproven) {
                    return this.refuse(unproven(named, this.system.name));
                }
                const shape = name(claim, found.model.program);
                const attested = this.held(shape, found.made, named);
                this.state = next;
                this.ran.push(shape);
                return {
                    ...given,
                    attested,
                    stdout: claim.keyed === true ? ordered(given.stdout) : given.stdout,
                };
            }
        }
        return this.refuse(unproven(named, this.system.name));
    }

    // invariant: an answer is attested when a case a real run attested on this system ran its claim; one a line of
    // `unattested.txt` waits for is given, marked and counted; one of a program a proof made up is given and counted as
    // declared; any other is more than its attested row, and refused.
    private held(shape: string, made: boolean, named: readonly string[]): boolean {
        if (made) {
            this.declared.push(shape);
            return false;
        }
        if (!this.#held) {
            return true;
        }
        const attestation = this.system.attestation ?? kitAttestation();
        if (attestation.claims[this.system.name]?.includes(shape) === true) {
            return true;
        }
        if (attestation.listed.includes(`${this.system.name}: ${shape}`)) {
            this.unattested.push(shape);
            return false;
        }
        return this.refuse(
            `nobody attested what \`${named.join(' ')}\` answers on ${this.system.name}, and no line of specs/systems/unattested.txt waits for it: attest it on ${this.system.name}, or list it there`,
        );
    }

    private found(program: string): undefined | { readonly made: boolean; readonly model: Model } {
        try {
            return this.system.model(program);
        } catch (error) {
            return this.refuse(error instanceof Error ? error.message : String(error));
        }
    }

    private refuse(message: string): never {
        this.refused.push(message);
        throw new Refused(message);
    }
}
