import type { Install } from '../../contract/documents.ts';
import { sameName } from './providers/registry.ts';

export type Requirement = Pick<Install, 'names' | 'plugin' | 'way'>;
export type Receipt = NonNullable<Install['receipts']>[number];

// invariant: a plugin is the one its install ran when no byte of it changed, or when only its words did. A record made
// before it kept what the plugin does holds no second digest, so there any byte is a change.
export function same(
    at: Pick<Install, 'runs' | 'source'>,
    one: { readonly runs: string; readonly source: string },
): boolean {
    return at.source === one.source || (at.runs !== undefined && at.runs === one.runs);
}

// invariant: a shared package is identified by its manager and name, independently of who installed it.
export function shared(
    record: Requirement,
    others: readonly Requirement[],
): (name: string) => boolean {
    return (name) =>
        others.some(
            (other) =>
                other.way === record.way &&
                other.plugin !== record.plugin &&
                other.names.some((one) => sameName(record.way, one, name)),
        );
}

// value: the names a record says Spwn installed before it kept receipts, none of which has one.
export function unsure({ added, receipts = [] }: Pick<Install, 'added' | 'receipts'>) {
    return added.filter((name) => !receipts.some((one) => one.name === name));
}

// invariant: the old added field remains readable but never creates a receipt, and a new receipt leaves the names
// still without one as they were.
export function withReceipts(record: Install, receipts: readonly Receipt[]): Install {
    const without = unsure(record).filter((name) => !receipts.some((one) => one.name === name));
    return { ...record, receipts, added: [...receipts.map((one) => one.name), ...without] };
}
