import type { Choice, Fleet } from '../../../../application/fleet/gateway.ts';
import { once } from '../deadline.ts';
import { refusedOf } from '../refused.ts';
import type { Link, Told } from '../watched.ts';
import { everyOf, isObject, textOf } from './asked.ts';
import { planOf } from './documents.ts';
import { installsOf } from './installed.ts';
import { aloneOf, partsOf } from './parts.ts';
import type { Mine } from './placed.ts';
import refusals from './refusals.generated.json' with { type: 'json' };
import { unreadOf } from '../unread.ts';

function machineOf(row: unknown): Choice['machines'][number] | undefined {
    const machine = textOf(row, 'machine');
    const from = textOf(row, 'from');
    if (!isObject(row) || machine === undefined || from === undefined) {
        return undefined;
    }
    const value = textOf(row, 'value');
    const resolved = textOf(row, 'resolved');
    return {
        machine,
        from,
        unknown: row.unknown === true,
        pending: row.pending === true,
        ...(value === undefined ? {} : { value }),
        ...(resolved === undefined ? {} : { resolved }),
    };
}

export function choicesOf(answer: unknown): readonly Choice[] | undefined {
    if (!isObject(answer)) {
        return undefined;
    }
    return everyOf(answer.settings, (row) => {
        const name = textOf(row, 'name');
        if (!isObject(row) || name === undefined || !Array.isArray(row.devices)) {
            return;
        }
        const machines = everyOf(row.machines, machineOf);
        const all = textOf(row, 'all');
        const shared = textOf(row.devices[0], 'with');
        return machines === undefined
            ? undefined
            : {
                  name,
                  machines,
                  ...(all === undefined ? {} : { all }),
                  ...(shared === undefined ? {} : { shared }),
              };
    });
}

function sentence(text: string): string {
    const { why } = refusedOf({ when: text.trim().replaceAll('--only', 'Keep') });
    return why.charAt(0).toUpperCase() + why.slice(1) + (/[.!?]$/u.test(why) ? '' : '.');
}

export function previewOf(link: Link, mine: Mine): NonNullable<Fleet['preview']> {
    return async (machine, only, remove, attempt) => {
        if (!mine(machine) || only === '') {
            throw new Error('Select a change on a local machine.');
        }
        const told = await once(
            link,
            {
                call: remove ? 'machinefile.apply' : 'machinefile.plan',
                input: {
                    machine,
                    ...(only === undefined ? {} : { only }),
                    ...(remove ? { remove: 'true' } : {}),
                },
                word: {},
            },
            attempt,
        );
        return plannedOf(told, machine, remove);
    };
}

export function plannedOf(told: Told, machine: string, remove = false) {
    const target = told.kind === 'answer' ? textOf(told.answer, 'machine') : undefined;
    if (target !== undefined && target !== machine) {
        throw new Error('The plan is for another computer. Review the current machine.');
    }
    const plan = remove ? removal(told) : told.kind === 'answer' ? planOf(told.answer) : undefined;
    if (plan === undefined) {
        if (told.kind === 'failure' && told.failure.repair !== undefined) {
            const { repair, when } = told.failure;
            throw new Error(`${sentence(when)} ${sentence(repair)}`);
        }
        throw new Error(unreadOf(told, 'a plan'));
    }
    if (told.kind !== 'answer') {
        return plan;
    }
    const installation = installsOf(told.answer);
    const holds = { file: textOf(told.answer, 'file'), parts: partsOf(told.answer) };
    return { ...plan, ...aloneOf(told.answer), holds, ...(installation ? { installation } : {}) };
}
function removal(told: Told) {
    if (told.kind === 'failure' && told.failure.code === refusals.unseen) {
        const subject = told.failure.subject ?? '';
        const digest = /^(?<digest>(?:[1-9][0-9]*-)?[a-f0-9]{16}), /u.exec(subject)?.groups?.digest;
        if (digest !== undefined && !subject.trimEnd().endsWith('…')) {
            return { digest, steps: subject.endsWith(': nothing to do') ? [] : [subject] };
        }
    }
    return;
}
