import { settled } from '@spwn/test/double';

import { running, sizedAll } from '../__setup__/kept.ts';
import { debian } from '../__setup__/library.ts';
import { fleet, released } from '../__setup__/machines.ts';
import { devAndLab } from '../__setup__/steps.ts';

afterEach(settled);

describe('room', () => {
    afterEach(released);

    test.each([
        ['a Mac of 6 GB refuses a second machine of 4 GB', true, ['dev'], 1],
        ['a computer that is no Mac is asked for no memory', false, ['dev', 'lab'], 0],
    ])('%s', async (_, mac, expected, asked) => {
        // Given - dev running and lab stopped, of 4 GB each, on a computer that would say 6 GB
        const lines: string[] = [];
        const on = await fleet(devAndLab, {
            guests: {
                ...debian([]),
                says: (line) => {
                    lines.push(line);
                    return line === '/usr/sbin/sysctl -n hw.memsize' ? '6442450944\n' : undefined;
                },
            },
            mac,
        });
        sizedAll(on, devAndLab);

        // When - its owner starts lab
        await on.run('machines', 'start', 'lab');

        // Then - the memory was asked on a Mac alone, and judged there
        expect(running(on)).toStrictEqual(expected);
        expect(lines.filter((line) => line.includes('hw.memsize'))).toHaveLength(asked);
    });
});
