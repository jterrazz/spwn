import type { Told } from './said.ts';
import type { Step } from './steps.ts';

// value: the states of the files the system brick's policy depends on, each with the lines of the policy that read it
// (packages/core/engine/system/internal/infrastructure/local/): the fuzz's gate must reach every one, on both systems.
export const policyStates = {
    'a file held is replaced at its name by a rename': 'held.ts:126 (still), held.ts:159 (locked)',
    'a file replaced under its descriptor is stated through it': 'held.ts:176 (the lock stated)',
    'a folder held and taken away is listed through it': 'held.ts:209 (held)',
    'a folder held is stated through it, at 0700': 'held.ts:102 (opened)',
    'a folder held is stated through it, not at 0700': 'held.ts:107 (opened)',
    'a folder others may write is stated by its name': 'held.ts:36 (judged), placed.ts:56',
    'a folder only its user may write is stated by its name': 'held.ts:36 (judged), placed.ts:56',
    'a folder that holds a name is asked to go (ENOTEMPTY)': 'door.ts:70 (numbered)',
    'a link is stated by its name': 'held.ts:27 (judged), placed.ts:45',
    'a lock is busy': 'held.ts:186 (busy)',
    'a lock is taken on the file put at a name whose file is held locked':
        'held.ts:186, held.ts:200',
    'a name is made in a folder held and taken away (ENOENT)': 'held.ts:136 (lockOpened)',
    'a non-folder is stated by its name': 'held.ts:30 (judged), placed.ts:48',
    'a write moves a file’s time': 'placed.ts:96 (aged)',
} as const;

export type PolicyState = keyof typeof policyStates;

// value: the branches of the emulated kernel the system brick's policy goes through, by the names of
// packages/test/double/src/kernel/branches.ts, each with the lines of the policy that take it: the gate's seeds must reach every one,
// on both emulated systems.
export const policyBranches = {
    'boot.fstat/done': 'held.ts:97 (opened), held.ts:176 (locked)',
    'boot.lstat/done':
        'held.ts:12 (described), held.ts:121 (identified), placed.ts:23, placed.ts:90',
    'boot.lstat/ENOENT': 'held.ts:17 (described), placed.ts:92 (aged)',
    'boot.mkdir/done': 'held.ts:43 (made), placed.ts:66 (made)',
    'boot.mkdir/EEXIST': 'held.ts:44 (made), placed.ts:68 (made)',
    'boot.openFolder/done': 'held.ts:89 (opened)',
    'boot.openFolder/ENOTDIR': 'held.ts:92 (opened)',
    'boot.readdir/done': 'placed.ts:103 (swept)',
    'boot.rm/done': 'placed.ts:78 (removed)',
    'boot.write/done': 'placed.ts:154 (written)',
    'flock/done': 'held.ts:186, held.ts:197 (locked)',
    'flock/EWOULDBLOCK': 'held.ts:189 (busy)',
    'fstatat/done': 'held.ts:127 (still), held.ts:233 (socket)',
    'openat/created': 'held.ts:143 (lockOpened)',
    'openat/ELOOP': 'held.ts:170 (a link)',
    'openat/ENOENT': 'held.ts:146 (lockOpened, asked again)',
    'openat/opened-existing': 'held.ts:143 (lockOpened)',
    'readdir/removed': 'held.ts:209 (held)',
    'renameat/ENOTEMPTY': 'door.ts:70 (numbered)',
    'renameat/replaced': 'held.ts:200 (swapped while taken)',
    'unlinkat/ENOTEMPTY': 'door.ts:70 (numbered)',
    'unlinkat/file': 'held.ts:230 (remove)',
} as const;

// value: a descriptor the run holds, by the name it was opened by: whether that name was since taken away or given
// another file, whether the descriptor holds a lock, and whether, when it was opened, the name's file before it was
// held locked.
type Held = {
    away: boolean;
    readonly folder: boolean;
    locked: boolean;
    readonly name: string;
    readonly replacing: boolean;
};

type OnHandle = Extract<Step, { readonly fd: number }>;

// value: the name a step opens by, from the run's own folder, and whether it opens a folder.
function openedBy(step: Step): undefined | { readonly folder: boolean; readonly name: string } {
    if (step.verb === 'openat' && step.dir === 0) {
        return { folder: step.flags.includes('O_DIRECTORY'), name: step.name };
    }
    if (step.verb === 'boot.openFolder' || step.verb === 'boot.openFile') {
        return { folder: step.verb === 'boot.openFolder', name: step.path };
    }
    return undefined;
}

// value: the names a step takes away or puts another file at, from the run's own folder.
function takenBy(step: Step): readonly string[] {
    if (step.verb === 'renameat' && step.dir === 0) {
        return [step.to, step.from];
    }
    if (step.verb === 'unlinkat' && step.dir === 0) {
        return [step.name];
    }
    return step.verb === 'boot.rm' ? [step.path] : [];
}

function folderMode(answer: string): number | undefined {
    const found = /^folder #\d+ mode (?<mode>\d+)/u.exec(answer)?.groups?.mode;
    return found === undefined ? undefined : Number.parseInt(found, 8) % 0o1000;
}

function stated(held: Held, answer: string): readonly PolicyState[] {
    const mode = folderMode(answer);
    const through: PolicyState[] = [];
    if (mode !== undefined) {
        through.push(
            mode === 0o700
                ? 'a folder held is stated through it, at 0700'
                : 'a folder held is stated through it, not at 0700',
        );
    }
    if (held.away && !held.folder) {
        through.push('a file replaced under its descriptor is stated through it');
    }
    return through;
}

function lockedBy(
    held: Held,
    step: Extract<Step, { readonly verb: 'flock' }>,
): readonly PolicyState[] {
    const taking = !step.flags.includes('LOCK_UN');
    held.locked = taking;
    return taking && held.replacing
        ? ['a lock is taken on the file put at a name whose file is held locked']
        : [];
}

// value: the states a run reaches through the descriptors it holds, followed by the names they were opened by.
class Tracker {
    readonly #held = new Map<number, Held>();
    readonly states: PolicyState[] = [];

    opened(step: Step, answer: string): void {
        const by = openedBy(step);
        const handle = /^fd#(?<handle>\d+)$/u.exec(answer)?.groups?.handle;
        if (by === undefined || handle === undefined) {
            return;
        }
        const replacing = [...this.#held.values()].some(
            (other) => other.away && other.locked && other.name === by.name,
        );
        this.#held.set(Number(handle), { ...by, away: false, locked: false, replacing });
    }

    taken(step: Step): void {
        const names = takenBy(step);
        for (const held of this.#held.values()) {
            if (names.includes(held.name) && !held.away) {
                held.away = true;
                if (step.verb === 'renameat' && step.to === held.name && !held.folder) {
                    this.states.push('a file held is replaced at its name by a rename');
                }
            }
        }
    }

    onHandle(step: OnHandle, answer: string): void {
        const held = this.#held.get(step.fd);
        if (held === undefined || answer.startsWith('errno')) {
            return;
        }
        if (step.verb === 'close') {
            this.#held.delete(step.fd);
        } else if (step.verb === 'flock') {
            this.states.push(...lockedBy(held, step));
        } else if (step.verb === 'readdir' && held.away && held.folder) {
            this.states.push('a folder held and taken away is listed through it');
        } else if (step.verb === 'fstat') {
            this.states.push(...stated(held, answer));
        }
    }

    inHeld(step: Step, answer: string): void {
        if (step.verb !== 'openat' || step.dir === 0 || answer !== 'errno ENOENT') {
            return;
        }
        if (step.flags.includes('O_CREAT') && this.#held.get(step.dir)?.away === true) {
            this.states.push('a name is made in a folder held and taken away (ENOENT)');
        }
    }
}

function byName(step: Step, answer: string): readonly PolicyState[] {
    if (step.verb !== 'boot.lstat' && !(step.verb === 'fstatat' && step.flags.length > 0)) {
        return [];
    }
    if (answer.startsWith('link ')) {
        return ['a link is stated by its name'];
    }
    const mode = folderMode(answer);
    if (mode !== undefined) {
        return [
            mode % 0o100 >= 0o20 || mode % 0o10 >= 0o2
                ? 'a folder others may write is stated by its name'
                : 'a folder only its user may write is stated by its name',
        ];
    }
    return answer.startsWith('errno') ? [] : ['a non-folder is stated by its name'];
}

function plain(step: Step, answer: string): readonly PolicyState[] {
    const states: PolicyState[] = [...byName(step, answer)];
    if (answer === 'errno ENOTEMPTY') {
        states.push('a folder that holds a name is asked to go (ENOTEMPTY)');
    }
    if (step.verb === 'flock' && /^errno E(?:AGAIN|WOULDBLOCK)$/u.test(answer)) {
        states.push('a lock is busy');
    }
    if (answer.endsWith(' mtime new')) {
        states.push('a write moves a file’s time');
    }
    return states;
}

// value: what one run reached: each verb with its answer (`ok` or the errno), and each state of the policy.
function reached(told: Told): readonly string[] {
    const tracker = new Tracker();
    const pairs: string[] = [];
    for (const [at, step] of told.steps.entries()) {
        const answer = told.answers[at] ?? '';
        pairs.push(`${step.verb} ${answer.startsWith('errno') ? answer.slice(6) : 'ok'}`);
        tracker.inHeld(step, answer);
        if ('fd' in step) {
            tracker.onHandle(step, answer);
        }
        if (!answer.startsWith('errno')) {
            tracker.taken(step);
            tracker.opened(step, answer);
        }
        pairs.push(...plain(step, answer));
    }
    return [...pairs, ...tracker.states];
}

// value: a run's reach added to the counts: how many times each verb's answer and each state of the policy was met.
export function tally(counts: Map<string, number>, told: Told): void {
    for (const each of reached(told)) {
        counts.set(each, (counts.get(each) ?? 0) + 1);
    }
}

// value: what the policy depends on (its states, or the branches of `wanted`) reached fewer times than `enough`, with
// how many times each was.
export function short(
    counts: ReadonlyMap<string, number>,
    enough: number,
    wanted: readonly string[] = Object.keys(policyStates),
): readonly (readonly [string, number])[] {
    return wanted
        .map((state) => [state, counts.get(state) ?? 0] as const)
        .filter(([, count]) => count < enough);
}
