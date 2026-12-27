import { settled } from '@spwn/test/double';
import { join } from 'node:path';

import { library } from '../../../machine/overview/specs/overview/__setup__/library.ts';
import { lay } from '../__setup__/laid.ts';
import { fleet, released } from '../__setup__/machines.ts';

afterEach(settled);

describe('engine', () => {
    afterEach(released);

    test('the fleet includes a stopped guest and a run on it records unread checks', async () => {
        // invariant: a stopped machine keeps its check declarations.
        // Given - a stopped guest following a file with one check

        const on = await fleet([{ name: 'dev', running: false }], { besides: () => library() });
        lay(join(on.project, 'dev.yaml'), "checks:\n    sip: 'on'\n");
        const followed = await on.run('machinefile', 'follow', '--on', 'dev', 'dev.yaml');
        const ran = await on.run('checks', 'run', '--on', 'dev');
        const listed = await on.run('checks', 'list');
        const missing = await on.run('checks', 'run', '--on', 'missing');
        const reset = await on.run('memory', 'reset', '--confirm', 'reset');
        const empty = await on.run('checks', 'list');

        // invariant: a reset forgets observations, and never which file a machine follows.
        // Then - only the stopped guest answered a row, until reset, and it follows its file still

        expect(missing[2]).toContain('extension.no-machine');
        expect([followed[0], ran[0], listed[0], reset[0], empty[0]]).toStrictEqual([0, 0, 0, 0, 0]);
        expect(ran[1]).toContain('"state":"unknown"');
        expect(listed[1]).toContain('"machinefile":"dev.yaml"');
        expect([
            listed[1].includes('"unread":1'),
            empty[1].includes('"rows":[]'),
            empty[1].includes('"machinefile":"dev.yaml"'),
        ]).toStrictEqual([true, true, true]);
    });
});
