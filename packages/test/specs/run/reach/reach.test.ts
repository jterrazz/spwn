import { reached, refusals } from '../../../route/reach.ts';

describe('reach', () => {
    test('a program refused is named once with who asked it first, and a run that reached for none says nothing', () => {
        // Given - the record of a run whose proofs asked `killall` twice and `sudo` once
        const record = [
            '/usr/bin/killall asked by sh Dock ',
            '/usr/bin/sudo asked by bun engine ',
            '/usr/bin/killall asked by sh Finder ',
        ].join('\n');

        // Then - each is one line, and an empty record is no failure
        expect(refusals(record).slice(1, -1)).toStrictEqual([
            '/usr/bin/killall asked by sh Dock',
            '/usr/bin/sudo asked by bun engine',
        ]);
        expect(refusals('')).toStrictEqual([]);
    });

    test('no program that changes the computer or reaches another one is on the list', () => {
        // Given - every line the guard is handed
        const names = new Set(
            reached([])
                .split('\n')
                .map((line) => line.split('/').at(-1)),
        );

        // Then - none ends a process, takes a right, opens a window or dials
        expect(
            [
                'curl',
                'defaults',
                'killall',
                'launchctl',
                'open',
                'osascript',
                'security',
                'ssh',
                'sudo',
                'systemctl',
                'tart',
            ].filter((name) => names.has(name)),
        ).toStrictEqual([]);
    });
});
