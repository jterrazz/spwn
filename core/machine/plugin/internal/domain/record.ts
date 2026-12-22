import type { Install } from '../../contract/documents.ts';

export type Requirement = Pick<Install, 'names' | 'plugin' | 'way'>;
export type Receipt = NonNullable<Install['receipts']>[number];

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
                other.names.includes(name),
        );
}

// invariant: the old added field remains readable but never creates a receipt.
export function withReceipts(record: Install, receipts: readonly Receipt[]): Install {
    return { ...record, receipts, added: receipts.map((one) => one.name) };
}
