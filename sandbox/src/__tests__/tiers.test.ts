import { markerForm } from '../linux/box.ts';
import { mounted } from '../linux/folder.ts';
import { collected, pattern } from '../real.ts';

// invariant: what decides a tier is pure and holds on any host: the marker's words, the name a box is asked to run,
// the names a file declares, and the mount that holds a folder.
describe('tiers', () => {
    test('the marker of R takes the guests the owner named and the runner of real.yaml, and no other words', () => {
        // Given - each marker a guest or a runner holds, and words that are not one
        const taken = [
            'tmp-bench3 throwaway guest, marked for T0-KIT by amendment 10, 2026-12-01',
            'tmp-desktop1-build throwaway guest, marked for T0-KIT by amendment 10, 2026-12-01',
            'github-actions throwaway runner, marked for TIER-R by amendment 61, 2026-12-02',
        ];
        const refused = [
            'development-linux throwaway guest, marked for T0-KIT by amendment 10, 2026-12-01',
            'tmp-bench3 throwaway guest, marked for T0-KIT by amendment 10, 2026-12-01 and more',
            '',
        ];

        // Then - each is taken or refused
        expect(taken.map((words) => markerForm.test(words))).toStrictEqual([true, true, true]);
        expect(refused.map((words) => markerForm.test(words))).toStrictEqual([false, false, false]);
    });

    test('a test is asked for by its whole name, every sign of a pattern escaped', () => {
        // Given - a describe and a test whose names hold the signs of a pattern
        const asked = pattern('runner (bounded)', 'exit 300 is refused? [yes] $HOME ^ |');

        // Then - the pattern matches that name alone
        expect(new RegExp(asked, 'u').test('runner (bounded) exit 300 is refused? [yes] $HOME ^ |')).toBe(true);
        expect(new RegExp(asked, 'u').test('runner (bounded) exit 300 is refused? [yes] $HOME ^ | too')).toBe(false);
    });

    test('a file that names two tests alike is refused, since one box could not tell which it ran', () => {
        // Given - a body that declares the same name twice
        const twice = () =>
            collected('runner', () => {
                test('one', () => undefined);
                test('one', () => undefined);
            });

        // Then - it is refused, with the name
        expect(twice).toThrow('refused: runner declares "one" twice');
    });

    test('the mount that holds a folder is the longest that leads to it, the last mounted when two stand at one place', () => {
        // Given - a table of mounts as /proc/self/mountinfo writes it
        const table = [
            '22 1 0:20 / / rw - overlay spwn-root rw',
            '23 22 0:21 / /tmp rw - tmpfs spwn-box rw',
            '24 22 7:0 /boxes/box-1/tmp /tmp rw - ext4 /dev/loop0 rw',
            '25 22 0:22 / /run rw - tmpfs spwn-run rw',
            '26 22 0:23 / /my\\040folder rw - ext4 /dev/vda1 rw',
        ].join('\n');

        // Then - each folder is held by the mount that says it
        expect(mounted(table, '/tmp/held-1')).toBe('ext4');
        expect(mounted(table, '/run/user')).toBe('tmpfs');
        expect(mounted(table, '/etc')).toBe('overlay');
        expect(mounted(table, '/tmpfiles')).toBe('overlay');
        expect(mounted(table, '/my folder/x')).toBe('ext4');
    });
});
