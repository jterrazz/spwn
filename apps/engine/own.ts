import type { Caller } from '@spwn/core/kernel/call/caller';

import { given } from './held.ts';

// value: the calls judged by the scope its owner gave a machine; every other may only look.
export const used = [
    'machines.cp',
    'machines.create',
    'machines.delete',
    'machines.exec',
    'machines.logs',
    'machines.restart',
    'machines.ssh',
    'machines.start',
    'machines.stop',
];

// invariant: the disk a machine names by a path alone is its own: each end of its copy that is one is that machine's,
// so none is ever a path of the Mac.
export function itsOwn(name: string, raw: string, { id }: Caller): string {
    if (name !== 'machines.cp') {
        return raw;
    }
    const words: Record<string, unknown> = { ...given(raw) };
    for (const end of ['source', 'destination']) {
        const path = words[end];
        if (typeof path === 'string' && path.startsWith('/')) {
            words[end] = `${id}:${path}`;
        }
    }
    return JSON.stringify(words);
}
