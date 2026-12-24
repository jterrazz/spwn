import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { ask, Router } from '../../../../../kernel/call/call.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { refillable } from '../../../../../kernel/record/record.ts';
import { asExpected, check, unknown, verdictOf } from '../../../../overview/contract/rows.ts';
import { compose, evidence, listing, store } from '../../../composition.ts';
import { list, run } from '../../../contract/checks.ts';
import type { Reader } from '../../../internal/application/checks.ts';

export const first = '2026-12-16T00:00:00.000Z';
export const later = '2026-12-16T00:30:00.000Z';
const context = background();

const judges: Reader['judges'] = async (asked, machine, only) => {
    const rows = [];
    for (const [item, program] of [
        ['filevault', 'fdesetup'],
        ['sip', 'csrutil'],
    ] as const) {
        if (only !== undefined && only !== item) {
            continue;
        }
        const reached = await machine
            .run(asked, program, 'status')
            .then(() => true)
            .catch(() => false);
        const head = { item, kind: check, want: 'on' };
        rows.push(
            reached ? { ...head, state: asExpected, have: 'on' } : { ...head, state: unknown },
        );
    }
    return { rows, verdict: verdictOf(rows) };
};

export function ground() {
    const shelf = inProcess();
    let at = first;
    let file = 'dev.yaml';
    let created = first;
    const given = {
        shelf,
        clock: () => new Date(at),
        creation: async (_context: unknown, name: string) =>
            await Promise.resolve(`${name}@${created}`),
        expected: async () =>
            await Promise.resolve(
                new Map([
                    ['filevault', 'on'],
                    ['sip', 'on'],
                ]),
            ),
        file: async () => await Promise.resolve(file),
    };
    const part = compose({ ...given, judges });
    const dev = newMachine('dev', part)
        .answer('FileVault is On.\n', 0, 'fdesetup', 'status')
        .answer('System Integrity Protection status: enabled.\n', 0, 'csrutil', 'status');
    const away = newMachine('away', part).unplug();
    const fleet = new Router();
    const stored = {
        ...given,
        names: async () => await Promise.resolve(['dev', 'away', 'new']),
        device: async () => await Promise.resolve('mini'),
    };
    fleet.list(listing(stored));
    return {
        summary: async () => await evidence(stored)(context, 'dev'),
        dev,
        away,
        part,
        recreate: () => {
            created = later;
        },
        follow: (next: string) => {
            file = next;
        },
        advance: (next = later) => {
            at = next;
        },
        reset: async () => {
            const emptied = store.keeping === refillable ? [store.name] : [];
            await shelf.empty(context, ...emptied);
            return { emptied };
        },
        list: async () => await ask(context, fleet, list, {}),
        run: async (only: null | string = null, machine = dev) => {
            const router = new Router();
            for (const call of part.calls ?? []) {
                router.list(call(machine));
            }
            return await ask(context, router, run, { only });
        },
    };
}
