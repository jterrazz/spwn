import { rebuilding } from '../../__setup__/rebuilding.ts';
import { another, pinned, sudoer } from '../__setup__/owned.ts';

function waiting(failures: number, boot: number) {
    const { host, technology, rebuild } = rebuilding(true, another, 40, boot);
    host.root = sudoer;
    const seen: string[] = [];
    let attempts = 0;
    technology.inside = async (_guest, words) => {
        if (words[0] === '/usr/bin/true') {
            attempts += 1;
            const exit = attempts <= failures ? 1 : 0;
            seen.push(`probe ${String(exit)}`);
            return { exit, output: '' };
        }
        if (words.includes('/bin/sh')) {
            seen.push('rotation');
        }
        if (words.includes('/bin/cat')) {
            seen.push('print');
        }
        return await Promise.resolve({ exit: 0, output: pinned });
    };
    return { technology, rebuild, seen };
}

describe('readiness', () => {
    test('the agent answers nonzero three times before a single rotation', async () => {
        // Given - the guest boots before its agent can run true
        const { rebuild, seen } = waiting(3, 3500);
        const result = await rebuild();
        // Then - no renewal until a zero exit
        expect(result[2]).toBe('');
        expect(seen).toStrictEqual([
            'probe 1',
            'probe 1',
            'probe 1',
            'probe 0',
            'rotation',
            'print',
        ]);
    });

    test('a late successful probe cannot authorize rotation past the deadline', async () => {
        // Given - the first retry falls beyond the boot window
        const { rebuild, seen } = waiting(1, 50);
        const result = await rebuild();
        // Then - only the first failed probe ran
        expect(result[2]).toContain('readiness probe answered exit 1');
        expect(seen).toStrictEqual(['probe 1']);
    });

    test('a persistent nonzero exit times out without attempting renewal', async () => {
        // Given - an agent that never becomes ready
        const { rebuild, seen, technology } = waiting(Infinity, 50);
        const result = await rebuild();
        // Then - timeout stops the clone with both disks kept
        expect(result[2]).toContain('readiness probe answered exit 1');
        expect(seen.length).toBeGreaterThan(0);
        expect(seen.every((line) => line === 'probe 1')).toBe(true);
        expect(technology.where('dev')).toBe('');
        expect(technology.asked().some((line) => line.startsWith('delete '))).toBe(false);
    });
});
