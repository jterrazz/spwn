// value: the group a job is listed under: one that failed its last run, one whose program is gone, Spwn's own, one of
// an app Spwn knows, or one it does not.
export const failing = 'failing';
export const orphan = 'orphan';
export const spwn = 'spwn';
export const known = 'known';
export const unknown = 'unknown';

// value: the groups in the order they are listed.
export const groups: readonly string[] = [failing, orphan, spwn, known, unknown];

// value: the groups a list says whole without `--all`: the ones that need the owner.
export const unfolded: readonly string[] = [failing, orphan];

// value: how a job runs now: a process it runs, or none while it waits.
export const running = 'running';
export const waiting = 'waiting';

// value: the folder of the home the jobs of the machine's user are files of, and the one their removal reaches.
export const folder = 'Library/LaunchAgents';

// value: one job as the job manager lists it, judged: the app it belongs to when Spwn knows it.
export type Job = {
    readonly label: string;
    readonly group: string;
    readonly app: string;
    readonly run: string;
    readonly pid: number;
    readonly exit: number;
};

// value: the labels of Spwn's own jobs, by their opening: the ids of every channel's program and app share it; theirs
// are the engine's to hand, through the machine, and never written here.
const ownOpenings: readonly string[] = ['sh.spwn.'];

// invariant: a job is Spwn's own by its label alone, which only Spwn's own install writes.
export function own(label: string): boolean {
    return ownOpenings.some((prefix) => label.startsWith(prefix));
}

// value: an app whose jobs Spwn knows, by the opening of their labels, as the owner's Macs were seen to carry them
// (2026-11-03, the launch owners Machines knew).
const apps: readonly (readonly [prefix: string, name: string])[] = [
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

// value: the app a job belongs to, by its label, when Spwn knows it.
export function app(label: string): string | undefined {
    return apps.find(([prefix]) => label.startsWith(prefix))?.[1];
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

const element = /<(?<closing>\/?)(?<name>[A-Za-z]+)[^>]*?\/?>|(?<chars>[^<]+)/gu;

function unescaped(text: string): string {
    return text
        .replaceAll('&lt;', '<')
        .replaceAll('&gt;', '>')
        .replaceAll('&quot;', '"')
        .replaceAll('&apos;', "'")
        .replaceAll('&amp;', '&');
}

type Reading = { depth: number; key: string; text: string; readonly words: Map<string, string> };

function opens(reading: Reading, tag: string, name: string | undefined): void {
    reading.text = '';
    if (name === 'dict' && !tag.endsWith('/>')) {
        reading.depth += 1;
    }
}

function closes(reading: Reading, name: string | undefined): void {
    if (name === 'dict') {
        reading.depth -= 1;
    }
    if (reading.depth !== 1) {
        return;
    }
    if (name === 'key') {
        reading.key = reading.text.trim();
    } else if (name === 'string' && reading.key !== '') {
        if (!reading.words.has(reading.key)) {
            reading.words.set(reading.key, reading.text.trim());
        }
        reading.key = '';
    }
}

// value: what each key of a job's file says first in words, read from the XML a property list is written in: the keys of
// the job itself, never those of a dictionary it holds, a comment aside; a file in another form says nothing.
function wordsOf(plist: string): ReadonlyMap<string, string> {
    const reading: Reading = { depth: 0, key: '', text: '', words: new Map() };
    for (const found of plist.replaceAll(/<!--[\s\S]*?-->/gu, '').matchAll(element)) {
        const { chars, closing, name } = found.groups ?? {};
        if (chars !== undefined) {
            reading.text += unescaped(chars);
        } else if (closing === '/') {
            closes(reading, name);
        } else {
            opens(reading, found[0], name);
        }
    }
    return reading.words;
}

// invariant: the program a job's file runs is its `Program`, else the first of its `ProgramArguments`; a file that
// names no program says none.
export function program(plist: string): string {
    const words = wordsOf(plist);
    const named = words.get('Program') ?? '';
    return named === '' ? (words.get('ProgramArguments') ?? '') : named;
}

// value: the label a job's file gives the job, none when it gives none.
export function labelled(plist: string): string {
    return wordsOf(plist).get('Label') ?? '';
}

// value: why a file is not the one of that job: it gives another label, or none Spwn can read, as a property list
// written in binary does.
export function notOf(plist: string): string {
    if (plist.startsWith('bplist')) {
        return 'is written in binary, so Spwn cannot read its label';
    }
    return labelled(plist) === '' ? 'gives no label Spwn can read' : 'is the file of another job';
}

function count(word: string): number | undefined {
    return /^[+-]?\d+$/u.test(word) ? Number(word) : undefined;
}

function jobOf(line: string): Job {
    const fields = line.split('\t');
    const [pid = '', status = '', label = ''] = fields;
    if (fields.length !== 3 || label === '') {
        throw new Error(`a line that is no job: ${JSON.stringify(line)}`);
    }
    let run = waiting;
    let runs = 0;
    if (pid !== '-') {
        const said = count(pid);
        if (said === undefined || said < 1) {
            throw new Error(`a process that is no number: ${JSON.stringify(line)}`);
        }
        [runs, run] = [said, running];
    }
    const exit = count(status);
    if (exit === undefined) {
        throw new Error(`a status that is no number: ${JSON.stringify(line)}`);
    }
    return { app: '', exit, group: '', label, pid: runs, run };
}

// invariant: `launchctl list` is a line of titles, then one line a job: its process or a dash, the status its last run
// exited with, its label, separated by tabs. Anything else is no list of a job manager, and nothing of it is read.
export function read(listed: string): readonly Job[] {
    const lines = listed.replace(/\n+$/u, '').split('\n');
    if (lines[0] !== 'PID\tStatus\tLabel') {
        throw new Error('no line of titles');
    }
    return lines.slice(1).map((line) => jobOf(line));
}

// value: the status `launchctl list` says of a run launchd ended itself, SIGKILL (-9) of a job idle or past its time:
// an end the job manager chose, never a run that failed. SIGTERM (-15) is sent from outside launchd as well, so a job
// it ended still shows as failing.
const endedByLaunchd: ReadonlySet<number> = new Set([-9]);

// invariant: a job that waits after a last run that failed is failing, Spwn's own included; a running one is never,
// nor one launchd itself ended by a signal (E2E-FIX-A #9). Then Spwn's own is Spwn's; then a job whose program is gone
// is an orphan; then one of an app Spwn knows is known, with its app; the rest is unknown.
function groupOf(job: Job, gone: boolean, knownApp: boolean): string {
    if (job.run === waiting && job.exit !== 0 && !endedByLaunchd.has(job.exit)) {
        return failing;
    }
    if (own(job.label)) {
        return spwn;
    }
    if (gone) {
        return orphan;
    }
    return knownApp ? known : unknown;
}

// value: a job judged: its group, and its app when Spwn knows it.
export function judge(job: Job, gone: boolean): Job {
    const name = app(job.label);
    return { ...job, app: name ?? job.app, group: groupOf(job, gone, name !== undefined) };
}

// value: the jobs by group, in the order the groups are listed, each group by label.
export function sorted(jobs: readonly Job[]): readonly Job[] {
    return jobs.toSorted(
        (a, b) =>
            groups.indexOf(a.group) - groups.indexOf(b.group) ||
            (a.label < b.label ? -1 : a.label > b.label ? 1 : 0),
    );
}
