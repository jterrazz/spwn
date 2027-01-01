import type { Reads } from '../../../kernel/call/call.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { verdict } from './rows.ts';
import type { Verdict } from './rows.ts';

// value: one thing a machine needs from its owner, as the needs brick read it on this Mac: its id, the check that
// found it, its tone, what it says, the repair in words, and whether `needs fix` runs a call for it.
export type Need = {
    readonly id: string;
    readonly check: string;
    readonly tone: string;
    readonly says: string;
    readonly repair: string;
    readonly fixes: boolean;
    readonly unread: boolean;
};

const need = wire.document('OverviewNeed', {
    id: wire.text(),
    check: wire.text(),
    tone: wire.text(),
    says: wire.text(),
    repair: wire.text(),
    fixes: wire.bool(),
    unread: wire.bool(),
});

// value: one line a page says of a machine where it is not open: the page that says it, its title, and the line.
export type Line = { readonly page: string; readonly title: string; readonly says: string };

const line = wire.document('Line', { page: wire.text(), title: wire.text(), says: wire.text() });

// value: everything a machine needs from its owner, ranked, then the line each page says of it, and, for a machine
// stopped now, that it is, and the processors and the memory in megabytes what runs it holds now, each left out when
// it holds none, and the title a face shows it by, the name the first run gave This Mac, left out for every other
// machine.
export type Overview = {
    readonly machine: string;
    readonly needs: readonly Need[];
    readonly verdict?: Verdict;
    readonly lines: readonly Line[];
    readonly stopped?: boolean;
    readonly cpus?: number;
    readonly memory?: number;
    readonly title?: string;
};

export const overviewDocument = wire.document('Overview', {
    machine: wire.text(),
    needs: wire.list(need),
    verdict: wire.sometimes(verdict),
    lines: wire.list(line),
    stopped: wire.sometimes(wire.bool()),
    cpus: wire.sometimes(wire.integer()),
    memory: wire.sometimes(wire.integer()),
    title: wire.sometimes(wire.text()),
});

export type Briefs = {
    readonly verdict?: Verdict;
    readonly machine: string;
    readonly lines: readonly Line[];
    readonly stopped?: boolean;
};

const briefs = wire.document('Briefs', {
    verdict: wire.sometimes(verdict),
    machine: wire.text(),
    lines: wire.list(line),
    stopped: wire.sometimes(wire.bool()),
});

const noInput = {} as const;

export const brief: Reads<typeof noInput, Briefs> = {
    answers: briefs,
    errors: [],
    example: 'overview brief dev',
    inputs: noInput,
    mark: 'reads',
    name: 'overview.brief',
    scope: 'never',
    summary:
        'Read the one line each page of the program says of a machine, for the overview and the menu bar.',
};

export const read: Reads<typeof noInput, Overview> = {
    answers: overviewDocument,
    errors: [],
    example: 'overview read dev',
    far: true,
    inputs: noInput,
    mark: 'reads',
    name: 'overview.read',
    scope: 'never',
    summary:
        'Read everything a machine needs from its owner, ranked, each need with its repair, and the line each page says of it.',
};
