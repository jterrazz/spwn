import type { Check, MachineChecks, Rule, Rules } from '../../../../application/fleet/model.ts';
import { everyOf, isObject, textOf } from './asked.ts';
import { checkOf } from './rows.ts';

// invariant: a check never observed is not read, whatever its row says.
function seenOf(row: unknown, observed: unknown): Check | undefined {
    const at = Date.parse(textOf(observed, textOf(row, 'item') ?? '') ?? '');
    return checkOf(row, Number.isFinite(at) ? at : undefined);
}

export function healthOf(answer: unknown): readonly MachineChecks[] | undefined {
    if (!isObject(answer) || !Number.isFinite(Date.parse(textOf(answer, 'at') ?? ''))) {
        return undefined;
    }
    return everyOf(answer.machines, (one) => {
        if (!isObject(one)) {
            return;
        }
        const machine = textOf(one, 'machine');
        const device = textOf(one, 'device');
        const machinefile = textOf(one, 'machinefile');
        const checks = everyOf(one.rows, (row) => seenOf(row, one.observed));
        const at = Date.parse(textOf(one, 'at') ?? '');
        if (machine === undefined || device === undefined || machinefile === undefined || !checks) {
            return;
        }
        return {
            machine,
            device,
            machinefile,
            checks,
            ...(Number.isFinite(at) ? { at } : {}),
        };
    });
}

function kindOf(kind: unknown): Rule['kind'] | undefined {
    if (kind === 'reports') {
        return 'Reports';
    }
    if (kind === 'acts') {
        return 'Takes action';
    }
    return kind === 'blocks' ? 'Blocks' : undefined;
}

function ruleOf(one: unknown): Rule | undefined {
    if (!isObject(one) || typeof one.on !== 'boolean') {
        return undefined;
    }
    const id = textOf(one, 'id');
    const sentence = textOf(one, 'sentence');
    const { caveat } = one;
    if (caveat !== undefined && (typeof caveat !== 'string' || caveat.trim() === '')) {
        return undefined;
    }
    const kind = kindOf(one.kind);
    if (id === undefined || sentence === undefined || !kind) {
        return undefined;
    }
    return withRun(
        {
            id,
            sentence,
            kind,
            on: one.on,
            ...(typeof one.inherited === 'boolean' ? { inherited: one.inherited } : {}),
            last: undefined,
            ...(caveat === undefined ? {} : { caveat }),
        },
        one.last,
    );
}
function withRun(rule: Rule, run: unknown): Rule | undefined {
    if (run === undefined) {
        return rule;
    }
    const at = Date.parse(textOf(run, 'at') ?? '');
    if (
        !isObject(run) ||
        !Number.isFinite(at) ||
        typeof run.machines !== 'number' ||
        typeof run.failed !== 'number' ||
        typeof run.retried !== 'number'
    ) {
        return undefined;
    }
    return { ...rule, last: { at, count: run.machines, failed: run.failed, retried: run.retried } };
}

export function rulesOf(answer: unknown): Rules | undefined {
    const upkeep = textOf(answer, 'upkeep');
    const rules = isObject(answer) ? everyOf(answer.rules, ruleOf) : undefined;
    return upkeep !== undefined && rules ? { upkeep, rules } : undefined;
}
