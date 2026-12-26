import type { Part, Plan } from '../../../../application/fleet/plan.ts';
import { isObject, textOf } from './asked.ts';

// value: the engine's sentences that install one plugin: by a manager, by a script, or by placing its files. A script
// value: names its plugin first, and its text may follow on other lines.
const INSTALLS = [
    /^install [^\n]+? for (?<plugin>@spwn\/[a-z0-9][a-z0-9._-]*)(?:,[^\n]*)?$/u,
    /^run the install script of (?<plugin>@spwn\/[a-z0-9][a-z0-9._-]*)(?:[:,]| from )/u,
    /^(?<plugin>@spwn\/[a-z0-9][a-z0-9._-]*): /u,
];
const VERSION = /^install [^ ]+ \((?<version>[^)]+)\) /u;
// value: past this, a sentence is said up to an end of its own; the whole stands with the exact steps. A list cut short
// value: says so, for it would read as whole.
const LONGEST = 80;
const ENDS = /; |: |, /gu;

function headOf(does: string): string {
    const [first = ''] = does.split('\n');
    const head = first.replace(/:$/u, '');
    if (head.length <= LONGEST) {
        return head;
    }
    const end = [...head.matchAll(ENDS)].findLast(({ index }) => index <= LONGEST);
    if (end === undefined) {
        return head;
    }
    const cut = head.slice(0, end.index);
    return end[0] === ', ' && cut.includes(', ') ? `${cut}, and more` : cut;
}

const rootOf = (step: unknown): Pick<Part, 'root'> =>
    isObject(step) && step.root === true ? { root: true } : {};

function named(plugin: string, does: string): Omit<Part, 'says'> {
    const version = VERSION.exec(does)?.groups?.version;
    return {
        plugin,
        ...(does.startsWith('run the install script of ') ? { script: true } : {}),
        ...(version === undefined ? {} : { version }),
    };
}

function partOf(step: unknown): Part {
    const does = textOf(step, 'does') ?? 'a step without a sentence';
    const says = headOf(does);
    const root = rootOf(step);
    if (!isObject(step) || step.key !== 'plugins' || step.removes === true) {
        return { says, ...root };
    }
    const plugin = INSTALLS.map((one) => one.exec(does)?.groups?.plugin).find(
        (one) => one !== undefined,
    );
    return {
        says,
        ...root,
        ...(plugin === undefined ? {} : named(plugin, does)),
    };
}

// value: the one app the plan's `plugins` step key is about, none as soon as a step of it is about another or about none.
export function aloneOf(answer: unknown): Pick<Plan, 'alone'> {
    const steps: readonly unknown[] =
        isObject(answer) && Array.isArray(answer.steps) ? answer.steps : [];
    const apps = new Set(
        steps
            .filter((step) => isObject(step) && step.key === 'plugins')
            .map((step) => partOf(step).plugin),
    );
    const [plugin] = apps;
    return apps.size === 1 && plugin !== undefined ? { alone: { key: 'plugins', plugin } } : {};
}

// value: everything a plan holds, its notices included, each by what it is for.
export function partsOf(answer: unknown): readonly Part[] {
    if (!isObject(answer)) {
        return [];
    }
    const steps: readonly unknown[] = Array.isArray(answer.steps) ? answer.steps : [];
    const notices: readonly unknown[] = Array.isArray(answer.notices) ? answer.notices : [];
    return [
        ...steps.map((step) => partOf(step)),
        ...notices.map((one) => ({
            says: headOf(textOf(one, 'says') ?? 'a notice without a sentence'),
        })),
    ];
}
