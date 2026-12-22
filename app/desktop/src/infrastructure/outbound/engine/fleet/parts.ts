import type { Part } from '../../../../application/fleet/gateway.ts';
import { isObject, textOf } from './asked.ts';

// value: the engine's sentences that install one plugin: by a manager, by a script, or by placing its files. A script
// value: names its plugin first, and its text may follow on other lines.
const INSTALLS = [
    /^install [^\n]+? for (?<plugin>@spwn\/[a-z0-9][a-z0-9._-]*)(?:,[^\n]*)?$/u,
    /^run the install script of (?<plugin>@spwn\/[a-z0-9][a-z0-9._-]*)(?:[:,]| from )/u,
    /^(?<plugin>@spwn\/[a-z0-9][a-z0-9._-]*): /u,
];
const VERSION = /^install [^ ]+ \((?<version>[^)]+)\) /u;
const LONGEST = 80;

function headOf(does: string): string {
    const [first = ''] = does.split('\n');
    const head = first.replace(/:$/u, '');
    return head.length > LONGEST ? `${head.slice(0, LONGEST)}…` : head;
}

function partOf(step: unknown): Part {
    const does = textOf(step, 'does') ?? 'a step without a sentence';
    const says = headOf(does);
    if (!isObject(step) || step.key !== 'plugins' || step.removes === true) {
        return { says };
    }
    const plugin = INSTALLS.map((one) => one.exec(does)?.groups?.plugin).find(
        (one) => one !== undefined,
    );
    const version = VERSION.exec(does)?.groups?.version;
    return {
        says,
        ...(plugin === undefined ? {} : { plugin }),
        ...(plugin === undefined || version === undefined ? {} : { version }),
    };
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
