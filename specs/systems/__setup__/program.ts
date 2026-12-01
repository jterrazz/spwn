import { posix } from 'node:path';

// value: a TCP port of a machine, as a share serves it on the tailnet or reaches it on the machine, or as a process
// listens on it.
export type Port = number;

// value: a TCP port a program of the machine listens on, and the address it listens at: `0.0.0.0` or `::` for every
// interface of its family, a loopback, the machine's address on the tailnet or on the network around it; and, for a
// program that speaks HTTP, the status it answers every request with, 0 for one that speaks no HTTP.
export interface Listener {
    readonly address: string;
    readonly http: number;
    readonly port: Port;
}

// value: the memory of a machine: all of it, and what the system could hand a program now.
export interface Memory {
    readonly available: number;
    readonly total: number;
}

// value: the disk a folder is on: its size and what is used of it.
export interface Disk {
    readonly size: number;
    readonly used: number;
}

// value: the machine at work as its kernel reports it: the name of its kernel, its processors, its load over one, five
// and fifteen minutes, its memory, the disk its root folder is on and, on a Mac, the volume its data is on, a size of 0
// for a system that has no such volume; then what it wrote to its disks and what its network received since it
// started. Every size is in bytes.
export interface Hardware {
    readonly data: Disk;
    readonly kernel: string;
    readonly load: readonly [number, number, number];
    readonly memory: Memory;
    readonly processors: number;
    readonly received: number;
    readonly root: Disk;
    readonly written: number;
}

// value: how a machine is powered: whether it has a battery, its charge in percent, and whether it draws from it now.
export interface Power {
    readonly battery: boolean;
    readonly onBattery: boolean;
    readonly percent: number;
}

// value: one job a job manager holds for the machine's user: the process it runs now, 0 when it waits, and the status
// its last run exited with.
export interface Job {
    readonly exit: number;
    readonly pid: number;
}

// value: whether a service runs now, in the word `systemctl is-active` prints.
export type Activity = 'active' | 'inactive';
export const active: Activity = 'active';
export const inactive: Activity = 'inactive';

// value: whether a service starts with the system, in the word `systemctl is-enabled` prints.
export type Startup = 'disabled' | 'enabled';
export const enabled: Startup = 'enabled';
export const disabled: Startup = 'disabled';

// value: one service a system's service manager knows: whether it runs now, and whether it starts with the system.
export interface Service {
    readonly activity: Activity;
    readonly startup: Startup;
}

// value: what a port the tailnet is served on reaches: a port of the machine's own loopback, over HTTP; whether the
// internet reaches it too, by Funnel, or the tailnet alone; and whether the tailnet is served it over plain http
// rather than https.
export interface Target {
    readonly funnel: boolean;
    readonly plain: boolean;
    readonly port: Port;
}

// value: the target as `tailscale serve` names it.
export function targetString(target: Pick<Target, 'port'>): string {
    return `http://127.0.0.1:${target.port}`;
}

// value: one account of a system: its name, its number, its login shell and its home.
export interface User {
    readonly home: string;
    readonly name: string;
    readonly shell: string;
    readonly uid: number;
}

// value: who owns a path: the machine's user, whose name no case says, or an account the state names.
export class Owner {
    readonly #account: string;
    readonly #user: boolean;

    constructor(name: string, user: boolean) {
        this.#account = name;
        this.#user = user;
    }

    // value: the name of the account that owns, and false for the machine's user, whose name no case says.
    account(): readonly [string, boolean] {
        return [this.#account, !this.#user];
    }

    // value: the owner as a person reads it.
    toString(): string {
        return this.#user ? "the machine's user" : this.#account;
    }
}

// value: the owner of every path the state names no owner of.
export const machineUser = new Owner('', true);

// value: the owner that is the account of that name.
export function account(name: string): Owner {
    return new Owner(name, false);
}

// value: a path made clean as Go's `path.Clean` makes it: no trailing slash but the root's, `.` for nothing.
export function clean(at: string): string {
    const cleaned = posix.normalize(at === '' ? '.' : at);
    return cleaned.length > 1 && cleaned.endsWith('/') ? cleaned.slice(0, -1) : cleaned;
}

// value: a whole number from 0 to 65535 written in decimal, as Go's `strconv.ParseUint(word, 10, 16)` reads it; none
// for any other word.
export function uint16(word: string): number | undefined {
    if (!/^\d+$/u.test(word)) {
        return undefined;
    }
    const number = Number(word);
    return number <= 65_535 ? number : undefined;
}

// value: the fields of a state, as a proof lays them and as a world on the PATH keeps them between two runs.
export interface Fields {
    casks: string[];
    files: Record<string, string>;
    folders: Record<string, boolean>;
    hardware: Hardware;
    held: string[];
    home: string;
    jobs: Record<string, Job>;
    listening: Listener[];
    loginUser: string;
    modes: Record<string, number>;
    moment: string;
    node: string;
    owners: Record<string, string>;
    packages: Record<string, string>;
    power: Power;
    services: Record<string, Service>;
    shares: Record<string, Target>;
    signed: Record<string, string>;
    uid: number;
    upgradable: string[];
    users: User[];
    workdir: string;
}

const nothing: Disk = { size: 0, used: 0 };

// value: the hardware of a state that reports none.
export const unreported: Hardware = {
    data: nothing,
    kernel: '',
    load: [0, 0, 0],
    memory: { available: 0, total: 0 },
    processors: 0,
    received: 0,
    root: nothing,
    written: 0,
};

// value: what a system holds that a program reads and writes: its files, each by its absolute path, the folders made
// that hold no file, the home of the one user a machine has, the folder a command run on the machine starts in, and
// the files whose lock a process that lives holds; the accounts it knows besides that user, and the owner and the mode
// (its permission bits) of each path that is not that user's or not laid as that user lays it; the packages its
// package manager holds and those its archive holds a newer version of; the services of its service manager; the
// account a Mac logs in at its start, none for one that asks; the casks Homebrew holds; the name the node is reached
// at on its tailnet, none for a node signed in to none, and what the tailnet is served, each target by its port; the
// hardware its kernel reports; the account each token a service takes is taken as; the number of the machine's user,
// the moment its clock says in UTC to the second (none for a clock that says none), how it is powered, the jobs its
// job manager holds for that user, and the TCP ports its programs listen on. Two programs meet here and nowhere else.
export class State implements Fields {
    casks: string[] = [];
    files: Record<string, string> = {};
    folders: Record<string, boolean> = {};
    hardware: Hardware = unreported;
    held: string[] = [];
    home = '';
    jobs: Record<string, Job> = {};
    listening: Listener[] = [];
    loginUser = '';
    modes: Record<string, number> = {};
    moment = '';
    node = '';
    owners: Record<string, string> = {};
    packages: Record<string, string> = {};
    power: Power = { battery: false, onBattery: false, percent: 0 };
    services: Record<string, Service> = {};
    shares: Record<string, Target> = {};
    signed: Record<string, string> = {};
    uid = 0;
    upgradable: string[] = [];
    users: User[] = [];
    workdir = '';

    constructor(fields: Partial<Fields> = {}) {
        Object.assign(this, fields);
    }

    // value: the state, with every record and list of its own, so that what one run writes is never seen by the state
    // it started from.
    clone(): State {
        return new State({
            casks: [...this.casks],
            files: { ...this.files },
            folders: { ...this.folders },
            hardware: this.hardware,
            held: [...this.held],
            home: this.home,
            jobs: { ...this.jobs },
            listening: [...this.listening],
            loginUser: this.loginUser,
            modes: { ...this.modes },
            moment: this.moment,
            node: this.node,
            owners: { ...this.owners },
            packages: { ...this.packages },
            power: this.power,
            services: { ...this.services },
            shares: { ...this.shares },
            signed: { ...this.signed },
            uid: this.uid,
            upgradable: [...this.upgradable],
            users: [...this.users],
            workdir: this.workdir,
        });
    }

    // invariant: a path the state names no owner of is the machine's user's, whose name no case says, since a real
    // run's guest names its user after the account that made it.
    owner(at: string): Owner {
        const name = this.owners[clean(at)];
        return name === undefined ? machineUser : account(name);
    }

    // invariant: a path the state names no mode of has the mode the machine's user lays it with, the umask 0002 a
    // guest's account runs with: 0664 for a file, 0775 for a folder.
    mode(at: string): number {
        const path = clean(at);
        const named = this.modes[path];
        if (named !== undefined) {
            return named;
        }
        return path in this.files ? 0o664 : 0o775;
    }

    // invariant: a path is there when it is a file, a folder the state holds, or a path whose owner the state names.
    exists(at: string): boolean {
        const path = clean(at);
        return path in this.files || path in this.owners || this.holds(path);
    }

    // invariant: a folder is there when it is the home or holds it, when it was made, or when a file is under it.
    holds(at: string): boolean {
        const folder = clean(at);
        if (folder === this.home || `${this.home}/`.startsWith(`${folder}/`) || folder === '/') {
            return true;
        }
        return (
            this.folders[folder] === true ||
            Object.keys(this.files).some((file) => file.startsWith(`${folder}/`))
        );
    }

    // value: the listener a connection to the loopback of IPv4 at that port reaches: one at `127.0.0.1`, or at
    // `0.0.0.0`, which listens on every interface of that family.
    loopback(port: Port): Listener | undefined {
        return this.listening.find(
            (listener) =>
                listener.port === port &&
                (listener.address === '127.0.0.1' || listener.address === '0.0.0.0'),
        );
    }

    // value: the listeners in the order a system lists them in the models: by port, then by address.
    listeners(): Listener[] {
        return [...this.listening].toSorted((a, b) =>
            a.port === b.port ? compare(a.address, b.address) : a.port - b.port,
        );
    }

    // value: the fields alone, as a world on the PATH writes them down between two runs.
    toJSON(): Fields {
        return { ...this };
    }
}

// value: two words in the order of their bytes, as Go's `strings.Compare` orders them.
export function compare(a: string, b: string): number {
    if (a === b) {
        return 0;
    }
    return a < b ? -1 : 1;
}

// value: an IP address written as Go's `netip.Addr.String` writes it, none for a word that is no address or carries a
// zone.
function canonical(word: string): string | undefined {
    if (
        /^(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/u.test(
            word,
        )
    ) {
        return word;
    }
    if (!word.includes(':') || word.includes('%')) {
        return undefined;
    }
    try {
        return new URL(`http://[${word}]/`).hostname.slice(1, -1);
    } catch {
        return undefined;
    }
}

// invariant: a listener a case starts listens at the address and the port it is given, and answers HTTP with the
// `STATUS` it is given, if any, from 100 to 599; nothing else is given, and it listens only where nothing listens on
// that address and port yet.
export function listen(
    state: State,
    env: Readonly<Record<string, string>>,
): readonly [State, boolean] {
    const port = uint16(env.PORT ?? '');
    const address = env.ADDRESS ?? '';
    const status = env.STATUS;
    const http = status === undefined ? 0 : Number(status);
    if (status !== undefined && (!/^[+-]?\d+$/u.test(status) || http < 100 || http > 599)) {
        return [state, false];
    }
    const given = status === undefined ? 2 : 3;
    const taken = state.listening.some((l) => l.address === address && l.port === port);
    if (
        Object.keys(env).length !== given ||
        port === undefined ||
        port === 0 ||
        canonical(address) !== address ||
        taken
    ) {
        return [state, false];
    }
    const next = state.clone();
    next.listening.push({ address, http, port });
    return [next, true];
}

// value: a process a case starts before its first run, by the word the case names it with and the variables it is
// given: what it leaves in the state while it lives, or false for a state it cannot start from.
export type Process = (
    state: State,
    env: Readonly<Record<string, string>>,
) => readonly [State, boolean];

// value: what a program answers to one run: its streams, byte for byte, and its exit status. Unproven is the answer of
// a claim to a run of its shape that no case has said, from a state no case laid: the run is then an error, never a
// guess.
export interface Answer {
    readonly exit: number;
    readonly stderr: string;
    readonly stdout: string;
    readonly unproven: boolean;
}

// value: an answer, every stream and the exit it does not name empty.
export function said(answer: Partial<Answer>): Answer {
    return { exit: 0, stderr: '', stdout: '', unproven: false, ...answer };
}

// value: the answer of a claim to a run no case has said.
export const unproven: Answer = said({ unproven: true });

// value: a string as Go's `%q` writes one of printable ASCII: between double quotes, a quote and a backslash escaped.
export function quote(text: string): string {
    return JSON.stringify(text);
}

// value: who a run runs as: the machine's user, as every run does, or root, behind `sudo -n`, which a real run
// reaches inside a guest the runner marked and nowhere else.
export type Caller = 0 | 1;
export const asUser: Caller = 0;
export const asRoot: Caller = 1;

// value: what a claim answers to a run, from the state it found and the words in the angle brackets of its shape.
export type Respond = (
    state: State,
    words: Readonly<Record<string, string>>,
    stdin: string,
) => readonly [Answer, State];

// value: one shape of a run a model answers, written as a person types it, a word in angle brackets standing for any
// word that is no option; who it runs as, its user when it says none; and what the program answers to it. Keyed is a
// run whose output is JSON with the members of each object in an order the program draws each time: it is read in the
// order keyed gives, on the model and from the real program alike.
export interface Claim {
    readonly answer: Respond;
    readonly as?: Caller;
    readonly keyed?: boolean;
    readonly shape: string;
}

// invariant: a JSON stream written one member a line reads the same whatever order its objects' members came in once
// the lines of each object are in the order of their text, each but the last closed by its comma. A line that opens an
// object or a list inside a member is left where it is, with the members around it.
export function keyed(stream: string): string {
    const lines = stream.split('\n');
    for (let open = 0; open < lines.length; open += 1) {
        if (!(lines[open] ?? '').endsWith('{')) {
            continue;
        }
        const end = closing(lines, open);
        if (end === undefined) {
            continue;
        }
        const members = lines
            .slice(open + 1, end)
            .map((member) => (member.endsWith(',') ? member.slice(0, -1) : member))
            .toSorted(compare);
        const commas = members.map((member, at) =>
            at < members.length - 1 ? `${member},` : member,
        );
        lines.splice(open + 1, commas.length, ...commas);
        open = end;
    }
    return lines.join('\n');
}

function closing(lines: readonly string[], open: number): number | undefined {
    let end = open + 1;
    while (end < lines.length) {
        const line = lines[end] ?? '';
        if (line.trim().startsWith('}')) {
            return end;
        }
        if (line.endsWith('{') || line.endsWith('[')) {
            return undefined;
        }
        end += 1;
    }
    return undefined;
}

// value: one program, as a function of the state: the shapes of the runs it answers, what it reads of a state, which
// is what an undo is held to, none for a program that reads nothing, and the variables a case of it sets beside the
// home, each pointing under the working directory, for a program that finds its files by a variable of its own; and
// the processes a case of it may start before its first run, by their words.
export interface Model {
    readonly claims: readonly Claim[];
    readonly env?: readonly string[];
    readonly observe?: (state: State) => string[];
    readonly program: string;
    readonly serves?: Readonly<Record<string, Process>>;
}

// value: the shape a run takes, said with the program first, as a case and a failure name it, and behind `sudo -n`
// for a run as root.
export function name(claim: Claim, program: string): string {
    const named = `${program} ${claim.shape}`.trim();
    return claim.as === asRoot ? `sudo -n ${named}` : named;
}

// invariant: a run matches a shape word for word: a literal is the same word, a word in angle brackets is any word
// that does not open with a dash, and the counts are equal.
export function match(claim: Claim, args: readonly string[]): Record<string, string> | undefined {
    const shape = claim.shape.split(' ').filter((part) => part !== '');
    if (shape.length !== args.length) {
        return undefined;
    }
    const words: Record<string, string> = {};
    for (const [at, part] of shape.entries()) {
        const given = args[at] ?? '';
        if (part.startsWith('<') && part.endsWith('>')) {
            if (given.startsWith('-')) {
                return undefined;
            }
            words[part.slice(1, -1)] = given;
        } else if (part !== given) {
            return undefined;
        }
    }
    return words;
}
