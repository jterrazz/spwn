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

function details(item: Record<string, unknown>) {
    const reason =
        leftOf(item) ??
        textOf(item, 'sentence') ??
        (item.failure === refusals.badMachinefile ? 'Its Machinefile is not valid.' : undefined);
    return {
        ...(typeof item.actor === 'string' ? { actor: item.actor } : {}),
        ...(typeof item.rule === 'string' ? { rule: item.rule } : {}),
        ...(typeof item.part === 'string' ? { part: item.part } : {}),
        ...(typeof item.took === 'number' ? { took: item.took } : {}),
        ...(reason === undefined ? {} : { sentence: reason }),
    };
}

export function journalOf(store: Store): Fleet['journal'] {
    return store.follow({
        loose: true,
        call: 'journal.show',
        what: 'the journal',
        read: (answer) =>
            isObject(answer)
                ? everyOf(answer.lines, (item) => {
                      const at = Date.parse(textOf(item, 'at') ?? '');
                      const who = textOf(item, 'call');
                      const result = textOf(item, 'outcome');
                      const output = textOf(item, 'output');
                      if (
                          !isObject(item) ||
                          !Number.isFinite(at) ||
                          who === undefined ||
                          result === undefined
                      ) {
                          return;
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
                  })
                : undefined,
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
