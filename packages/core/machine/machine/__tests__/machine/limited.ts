import { over } from '../../composition.ts';
import type { Page } from '../../contract/documents.ts';
import { macOS } from '../../internal/domain/machine.ts';
import { Host } from './host.adapter.ts';

// value: the calls of two computers with no place for one more machine: two macOS run beside a third on one, and what
// runs on the other leaves too little memory for `web`.
export function limited(
    pages: readonly Page[],
): Readonly<Record<'onMacs' | 'onSmall', ReturnType<typeof over>['calls']>> {
    const macs = new Host(
        { name: 'one', state: 'running', system: macOS },
        { name: 'two', state: 'running', system: macOS },
        { name: 'three', state: 'stopped', system: macOS },
    );
    const small = Object.assign(
        new Host({ name: 'lab', state: 'running' }, { name: 'web', state: 'stopped' }),
        { memory: async () => await Promise.resolve(16_384) },
    );
    small.sizes = new Map([
        ['lab', { memory: 8192 }],
        ['web', { memory: 12_288 }],
    ]);
    return { onMacs: over(macs, pages).calls, onSmall: over(small, pages).calls };
}

// value: what they answer: one machine asked with more than the computer has, and one meant by a mark where nothing
// tells it from the next.
export const limitedLines: readonly string[] = [
    'machines.create | machine.over-mac | onSmall | machines create box --image base --memory 32G | 2 |  | machine.over-mac: 32G of memory asked, this Mac has 16G',
    'machines.delete | confirmation.untold | onSmall | machines delete web --seen 5e1f --confirm web | 2 |  | confirmation.untold: web',
];
