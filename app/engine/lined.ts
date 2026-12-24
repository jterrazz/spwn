import type { Meta } from '@spwn/core/kernel/call/call';

// value: these calls also change state without a confirmation.
const unasked = new Set([
    'images.build',
    'images.update',
    'machines.create',
    'needs.fix',
    'upkeep.set',
    'vault.add',
    'vault.grant',
]);

// value: whether the journal keeps a line of a call once it has ended.
export function lined(meta: Meta): boolean {
    return meta.confirms || unasked.has(meta.name);
}
