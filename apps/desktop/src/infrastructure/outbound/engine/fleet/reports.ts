import type { JournalEntry } from '../../../../application/fleet/entry.ts';
import type { BackgroundJob } from '../../../../application/fleet/exposed.ts';
import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Store } from '../store.ts';
import { everyOf, isObject, listOf, numberOf, textOf } from './asked.ts';
import refusals from './refusals.generated.json' with { type: 'json' };

// value: why a clean-up of throwaways stopped at a machine: nothing proves its guest, or it is another's.
const DOUBTED = new Set<unknown>([refusals.doubtful, refusals.left]);
const STRANGE = new Set<unknown>([refusals.leftStrange, refusals.strange]);

// invariant: a guest that is another's is never said to be deleted, nor is anything asked of its owner: Spwn leaves it
// invariant: alone either way.
function leftOf(item: Record<string, unknown>): string | undefined {
    const strange = STRANGE.has(item.failure);
    if (item.call !== 'machines.cleanup' || !(strange || DOUBTED.has(item.failure))) {
        return undefined;
    }
    const left = textOf(item, 'target') ?? '';
    const what = left === '' ? 'a stopped machine' : left;
    const many = / and \d+ others?$/u.test(left);
    return strange
        ? `It left ${what}: Spwn did not make what is there now`
        : `It left ${what}: Spwn cannot be sure it made what is there. Delete ${many ? 'the ones' : 'it if'} you do not need${many ? '' : ' it'}`;
}

// value: why an act a machine asked was refused, when it was not for what it may do.
const KEPT: ReadonlyMap<unknown, string> = new Map([
    [refusals.badMachinefile, 'Its Machinefile is not valid.'],
    [refusals.holdsSecret, 'It holds a secret'],
    [refusals.macOnly, 'Only a person can do this'],
    [refusals.notItsOwn, 'A machine does this only to those it made'],
    [refusals.onItself, 'No machine does this to itself'],
    [refusals.overMac, 'It asked for more than this Mac has'],
    [refusals.reachesHigher, 'It may do more than the one that asked'],
    [refusals.shielded, 'It is protected from other machines'],
]);

const CANCELLED = new Set<unknown>([
    refusals.cancelled,
    refusals.cancelledMidway,
    refusals.cancelledQueued,
    refusals.signInCancelled,
]);
const CANCEL = /^cancel of the sign-in\b/mu;
const NEAR = 60_000;

// invariant: a sign-in its person cancelled is one line, its own, which names the service: the line of that cancel goes.
function eachOnce(lines: readonly JournalEntry[]): readonly JournalEntry[] {
    const told = new Set<JournalEntry>();
    for (const signIn of lines.filter((one) => one.cancelled)) {
        const cancel = lines.find(
            (one) =>
                !told.has(one) &&
                one.who === 'operations.cancel' &&
                one.result === 'done' &&
                one.where === signIn.where &&
                Math.abs(one.at - signIn.at) < NEAR &&
                CANCEL.test(one.output ?? ''),
        );
        if (cancel !== undefined) {
            told.add(cancel);
        }
    }
    return told.size === 0 ? lines : lines.filter((one) => !told.has(one));
}

function askerOf(item: Record<string, unknown>): JournalEntry['asker'] {
    const [name, creation] = [textOf(item, 'machine'), textOf(item, 'creation')];
    const needs = textOf(item, 'needs');
    return name === undefined && item.actor !== 'machine'
        ? undefined
        : {
              ...(creation === undefined ? {} : { creation }),
              name: name ?? '',
              ...(needs === undefined ? {} : { needs }),
              ...(typeof item.times === 'number' ? { times: item.times } : {}),
          };
}

function details(item: Record<string, unknown>) {
    const asker = askerOf(item);
    const reason = leftOf(item) ?? textOf(item, 'sentence') ?? KEPT.get(item.failure);
    const cancelled = item.call === 'accounts.sign-in' && CANCELLED.has(item.failure);
    return {
        ...(cancelled ? { cancelled } : {}),
        ...(typeof item.actor === 'string' ? { actor: item.actor } : {}),
        ...(asker === undefined ? {} : { asker }),
        ...(typeof item.rule === 'string' ? { rule: item.rule } : {}),
        ...(typeof item.part === 'string' ? { part: item.part } : {}),
        ...(typeof item.took === 'number' ? { took: item.took } : {}),
        ...(reason === undefined ? {} : { sentence: reason }),
    };
}

function lineOf(item: unknown): JournalEntry | undefined {
    const at = Date.parse(textOf(item, 'at') ?? '');
    const who = textOf(item, 'call');
    const result = textOf(item, 'outcome');
    const output = textOf(item, 'output');
    if (!isObject(item) || !Number.isFinite(at) || who === undefined || result === undefined) {
        return undefined;
    }
    return {
        at,
        who,
        what: textOf(item, 'failure') ?? result,
        result,
        ...details(item),
        call: who,
        where: textOf(item, 'target') ?? '',
        duration: 0,
        ...(output === undefined ? {} : { output }),
    };
}

/** The lines of the Journal, read from the engine's answer. */
export function linesOf(answer: unknown): readonly JournalEntry[] | undefined {
    const lines = everyOf(listOf(answer, 'lines'), lineOf);
    return lines && eachOnce(lines);
}

export function journalOf(store: Store): Fleet['journal'] {
    return store.follow({
        loose: true,
        call: 'journal.show',
        what: 'the journal',
        read: linesOf,
    });
}

const STATES: Readonly<Record<string, string>> = {
    failing: 'Last run failed',
    orphan: 'Program missing',
};

const OWN = { app: 'Spwn', own: true } as const;

function jobOf(one: unknown): BackgroundJob | undefined {
    const [name, group, run] = [textOf(one, 'label'), textOf(one, 'group'), textOf(one, 'run')];
    if (name === undefined || group === undefined || run === undefined) {
        return undefined;
    }
    const broken = Object.hasOwn(STATES, group) ? STATES[group] : undefined;
    const app = textOf(one, 'app') ?? '';
    const running = run === 'running';
    return {
        ...(app === '' ? {} : { app }),
        ...(broken === undefined ? {} : { broken: true }),
        name,
        ...(group === 'spwn' ? OWN : {}),
        ...(running ? { running } : {}),
        state: broken ?? (running ? 'Running' : 'Waiting'),
    };
}

// value: a group the engine only counts, when it was not asked for every job.
function countedOf(one: unknown): BackgroundJob | undefined {
    const [name, many] = [textOf(one, 'group'), numberOf(one, 'jobs')];
    return name === undefined || many === undefined || many < 0 || !Number.isSafeInteger(many)
        ? undefined
        : { many, name, state: 'Not named' };
}

export function jobsOf(answer: unknown): readonly BackgroundJob[] | undefined {
    const named = everyOf(listOf(answer, 'automations'), jobOf);
    const counted = everyOf(listOf(answer, 'folded'), countedOf);
    return named && counted ? [...named, ...counted] : undefined;
}
