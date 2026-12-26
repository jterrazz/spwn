import type { Meta } from '@spwn/core/kernel/call/call';

// value: these calls also change state without a confirmation. A sign-in is a line as a sign-out is. A start is a line as a stop is, whoever asks it; one that
// keeping a machine running makes is written by what keeps it so, and one inside a restart is the line of the restart.
const unasked = new Set([
    'accounts.sign-in',
    'images.build',
    'images.update',
    'machines.create',
    'machines.start',
    'needs.fix',
    'upkeep.set',
    'vault.add',
    'vault.grant',
]);

// value: whether the journal keeps a line of a call once it has ended.
export function lined(meta: Meta): boolean {
    return meta.confirms || unasked.has(meta.name);
}
