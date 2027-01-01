import type { Reads } from '../../../kernel/call/call.ts';
import { refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { row, verdict } from '../../overview/contract/rows.ts';
import type { Judged } from '../../overview/contract/rows.ts';

export const noCheck = new Mode({
    code: 'checks.no-check',
    repair: 'give the name of a check the machine expects, or leave out --only to read them all',
    type: refused,
    when: 'the machine expects no check of that name',
});

const inputs = {
    only: { how: 'flag', held: 'optional', help: 'read just this check by name' },
} as const;
const empty = {} as const;

export type Checked = Judged & { readonly machine: string; readonly at: string };
const result = { machine: wire.text(), rows: wire.list(row), verdict };
const checked = wire.document('Checked', { ...result, at: wire.text() });

export type Last = Judged & {
    readonly machine: string;
    readonly device: string;
    readonly machinefile: string;
    readonly at?: string;
    readonly observed: Readonly<Record<string, string>>;
};
const last = wire.document('LastChecks', {
    ...result,
    device: wire.text(),
    machinefile: wire.text(),
    at: wire.sometimes(wire.text()),
    observed: wire.map(wire.text()),
});
export type Fleet = { readonly at: string; readonly machines: readonly Last[] };
const fleet = wire.document('CheckedFleet', { at: wire.text(), machines: wire.list(last) });

export const run: Reads<typeof inputs, Checked> = {
    name: 'checks.run',
    mark: 'reads',
    far: true,
    inputs,
    answers: checked,
    errors: [noCheck],
    scope: 'never',
    summary: 'Read every check the machine expects, or just one by name. Nothing on it changes.',
    example: 'checks run --on dev --only filevault',
};
export const list: Reads<typeof empty, Fleet> = {
    name: 'checks.list',
    mark: 'reads',
    far: true,
    inputs: empty,
    // value: what a run or the need of the checks found last, and what the files expect. A file is edited by hand with no
    // act, and a result is said old after a day.
    fresh: {
        after: [
            'checks.run',
            'extensions.*',
            'machinefile.*',
            'machines.*',
            'memory.reset',
            'overview.expected',
            'settings.*',
        ],
        most: 60,
    },
    answers: fleet,
    errors: [],
    scope: 'never',
    summary: 'Show the last checks of each machine and when each was read, without running any.',
    example: 'checks list',
};
