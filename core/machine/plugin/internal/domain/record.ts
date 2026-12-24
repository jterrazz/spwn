import type { Install } from '../../contract/documents.ts';
import { sameName } from './providers/registry.ts';

export type Requirement = Pick<Install, 'names' | 'plugin' | 'way'>;
export type Receipt = NonNullable<Install['receipts']>[number];

export function same(
    at: Pick<Install, 'runs' | 'source'>,
    one: { readonly runs: string; readonly source: string },
): boolean {
    return at.source === one.source || at.runs === one.runs;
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

// invariant: what a record says it added is what it holds a receipt of.
export function withReceipts(record: Install, receipts: readonly Receipt[]): Install {
    return { ...record, receipts, added: receipts.map((one) => one.name) };
}
