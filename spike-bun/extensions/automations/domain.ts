export const groups = ['failing', 'orphan', 'spwn', 'known', 'unknown'] as const;

export type Group = (typeof groups)[number];

// value: the groups a list says whole without `--all`: the ones that need the owner.
export const unfolded: readonly Group[] = ['failing', 'orphan'];

// value: the folder of the home the jobs of the machine's user are files of, and the one their removal reaches.
export const folder = 'Library/LaunchAgents';

export type Job = {
    app: string;
    exit: number;
    group: Group;
    label: string;
    pid: number;
    run: 'running' | 'waiting';
};

// value: the labels of Spwn Next's own jobs, by their opening; the released Spwn's are the engine's to hand, through
// the machine, and never written here.
const ownOpenings = ['sh.spwn.', 'com.jterrazz.spwn.next'];

// invariant: a job is Spwn's own by its label alone, which only Spwn's own install writes.
export function own(label: string): boolean {
    return ownOpenings.some((opening) => label.startsWith(opening));
}

const apps: readonly (readonly [string, string])[] = [
    ['com.github.facebook.watchman', 'watchman'],
    ['com.canonical.multipass', 'multipass'],
    ['TC3Q7MAJXF.com.adguard.safari.', 'AdGuard'],
    ['com.adguard.', 'AdGuard'],
    ['notion.id.', 'Notion'],
    ['dev.orbstack.', 'OrbStack'],
    ['com.docker.', 'Docker'],
    ['com.bjango.istatmenus', 'iStat Menus'],
    ['com.anthropic.claudefordesktop', 'Claude'],
    ['com.discord.', 'Discord'],
    ['io.tailscale.', 'Tailscale'],
    ['com.google.keystone', 'Google Updater'],
    ['com.microsoft.', 'Microsoft'],
];

export function app(label: string): string {
    return apps.find(([opening]) => label.startsWith(opening))?.[1] ?? '';
}

// invariant: the file of a job of the user is `<label>.plist`, right in the user's `Library/LaunchAgents`: a label
// that would make it climb or leave that folder, a slash or a leading dot in it, names no file, and nothing is read
// or deleted.
export function file(label: string): string {
    if (label === '' || label.startsWith('.') || /[/\\\0]/u.test(label)) {
        throw new Error(`a label that names no file: ${JSON.stringify(label)}`);
    }
    return `${label}.plist`;
}

// invariant: the program a job's file runs is its `Program`, else the first of its `ProgramArguments`, read from the
// XML a property list is written in; a file in another form, or one that names no program, says none.
export function program(plist: string): string {
    const named = /<key>\s*Program\s*<\/key>\s*<string>([^<]*)<\/string>/u.exec(plist)?.[1];
    const first = /<key>\s*ProgramArguments\s*<\/key>\s*<array>\s*<string>([^<]*)<\/string>/u.exec(
        plist,
    )?.[1];
    return (named ?? first ?? '').trim();
}

function whole(written: string): number | undefined {
    return /^-?\d+$/u.test(written) ? Number(written) : undefined;
}

// invariant: `launchctl list` is a line of titles, then one line a job: its process or a dash, the status its last run
// exited with, its label, separated by tabs. Anything else is no list of a job manager, and nothing of it is read.
export function read(listed: string): Job[] {
    const [titles, ...lines] = listed.replace(/\n+$/u, '').split('\n');
    if (titles !== 'PID\tStatus\tLabel') {
        throw new Error('no line of titles');
    }
    return lines.map((line) => {
        const [process = '', status = '', label = '', ...more] = line.split('\t');
        if (more.length > 0 || label === '') {
            throw new Error(`a line that is no job: ${JSON.stringify(line)}`);
        }
        const pid = process === '-' ? 0 : whole(process);
        if (pid === undefined || (process !== '-' && pid < 1)) {
            throw new Error(`a process that is no number: ${JSON.stringify(line)}`);
        }
        const exit = whole(status);
        if (exit === undefined) {
            throw new Error(`a status that is no number: ${JSON.stringify(line)}`);
        }
        return {
            app: '',
            exit,
            group: 'unknown',
            label,
            pid,
            run: pid === 0 ? 'waiting' : 'running',
        };
    });
}

// invariant: a job of the released Spwn is Spwn's, failing or not, since nothing here acts on it. Then a job that
// waits after a last run that failed is failing, Spwn Next's own included; a running one is never. Then Spwn's own is
// Spwn's; then a job whose program is gone is an orphan; then one of an app Spwn knows is known, with its app; the
// rest is unknown.
export function judge(job: Job, gone: boolean, released: boolean): Job {
    const known = app(job.label);
    let group: Group = 'unknown';
    if (released) {
        group = 'spwn';
    } else if (job.run === 'waiting' && job.exit !== 0) {
        group = 'failing';
    } else if (own(job.label)) {
        group = 'spwn';
    } else if (gone) {
        group = 'orphan';
    } else if (known !== '') {
        group = 'known';
    }
    return { ...job, app: known, group };
}

export function sorted(jobs: readonly Job[]): Job[] {
    return jobs.toSorted((one, other) => {
        const rank = groups.indexOf(one.group) - groups.indexOf(other.group);
        if (rank !== 0) {
            return rank;
        }
        return one.label < other.label ? -1 : Number(one.label > other.label);
    });
}
