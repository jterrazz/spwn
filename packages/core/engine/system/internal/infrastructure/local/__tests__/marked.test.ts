import type { Boot, Described } from '../../../../contract/kernel.ts';
import { settledOf } from '../marked.ts';

const now = 1_800_000_000_000;

function changed(ago: number, kind: Described['kind'] = 'file'): Described {
    const file = BigInt(now - ago) * 1_000_000n;
    return {
        born: 0n,
        dev: 1n,
        ino: 2n,
        kind,
        mode: 0o644,
        mtime: 0,
        nlink: 1,
        rdev: 0n,
        size: 41,
        uid: 501,
        wrote: { bytes: 0n, file },
    };
}

function undatedOf({ wrote: _wrote, ...told }: Described): Described {
    return told;
}

// value: a kernel at whose every path that stands.
function standing(told: Described | undefined): Pick<Boot, 'lstat'> {
    return {
        lstat: async () =>
            await Promise.resolve(told === undefined ? { errno: 2 } : { value: told }),
    };
}

describe('marked', () => {
    test('a path has a mark once its last change is older than the grain of the clock', async () => {
        // Given - a file changed a little over two seconds ago, and one changed a millisecond before it
        const clock = { now: () => now + 0.5 };
        const [one, other] = [changed(2001), changed(2002)];

        // When - the mark of each is read
        const marks = [
            await settledOf(standing(one), clock)('/a'),
            await settledOf(standing(other), clock)('/a'),
        ];

        // Then - each has its own
        expect(marks.every((mark) => mark !== undefined)).toBe(true);
        expect(marks[0]).not.toBe(marks[1]);
    });

    // invariant: two changes within one grain of a file system's clock bear one date, so a file that changed that lately
    // may change again and look the same: it has no mark.
    test.each([
        ['changed within the grain', changed(2000)],
        ['is dated later than now', changed(-60_000)],
        ['is a link', changed(60_000, 'link')],
        ['has no date only the system sets', undatedOf(changed(60_000))],
        ['does not stand', undefined],
    ])('a path that %s has none', async (_name, told) => {
        // Given - what stands at the path
        const read = settledOf(standing(told), { now: () => now });

        // When - its mark is read
        const mark = await read('/a');

        // Then - it has none
        expect(mark).toBeUndefined();
    });
});
