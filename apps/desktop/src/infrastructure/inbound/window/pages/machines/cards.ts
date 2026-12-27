import type { Query } from '../../../../../application/routes/route.ts';
import type { Checked, Row } from './rows.ts';

// value: a card of Machines: a device's row as its head, then the machines a filter keeps.
export type Card = {
    readonly device: string;
    readonly first: boolean;
    readonly rows: readonly Row[];
};

// value: what a State filter keeps: the words its address carries, each a key of the state word.
function stateKeeps(wanted: string, row: Row): boolean {
    return wanted === row.state.key || (wanted === 'running' && row.state.key === 'busy');
}

function checksKeep(wanted: string, checks: Checked): boolean {
    if (wanted === 'fail') {
        return checks.kind === 'count' && checks.failing;
    }
    if (wanted === 'unread') {
        return checks.kind === 'unread';
    }
    if (wanted === 'pass') {
        return checks.kind === 'count' && !checks.failing && checks.pass === checks.total;
    }
    return true;
}

// invariant: every filter of the address must hold for a row to match: the search in its id, name and Machinefile;
// its state; its checks; its device; and the one check that fails on it.
export function matches(query: Query, row: Row): boolean {
    const search = (query.q ?? '').toLowerCase();
    const said = `${row.id} ${row.name} ${row.machinefile}`.toLowerCase();
    return (
        (search === '' || said.includes(search)) &&
        (query.state === undefined || stateKeeps(query.state, row)) &&
        (query.checks === undefined || checksKeep(query.checks, row.checks)) &&
        (query.host === undefined || row.device === query.host) &&
        (query.check === undefined || row.failing.has(query.check))
    );
}

const FILTERED = ['q', 'state', 'checks', 'host', 'check'] as const;

export function filtering(query: Query): boolean {
    return FILTERED.some((key) => (query[key] ?? '') !== '');
}

// invariant: a filter keeps a card when its device or one of its machines matches, and the device's row stays its
// card's head even when it does not match itself (F5 C); with no filter, every card shows whole.
export function cardsOf(rows: readonly Row[], query: Query): readonly Card[] {
    const any = filtering(query);
    const kept = rows.filter((row) => !any || matches(query, row));
    return rows
        .filter((row) => row.head)
        .filter((head) => kept.some((row) => row.device === head.device))
        .map((head, at) => ({
            device: head.device,
            first: at === 0,
            rows: [head, ...kept.filter((row) => !row.head && row.device === head.device)],
        }));
}
