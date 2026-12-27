import { servers } from '@spwn/extensions/servers';
import { settled } from '@spwn/test/double';

import { fleet, released } from '../__setup__/machines.ts';
import { devAndLab } from '../__setup__/steps.ts';

// value: the machines a list of servers names, in the order of their names.
function namesIn(said: string): string[] {
    return [...said.matchAll(/"machine":"(?<name>[^"]*)"/gu)]
        .map(({ groups }) => groups?.name ?? '')
        .toSorted();
}

afterEach(settled);

describe('servers', () => {
    afterEach(released);

    test('servers list names the servers of every machine, and with --on the ones of that machine alone, and starts none', async () => {
        // Given - dev running and lab stopped, both servers
        const on = await fleet(devAndLab, {
            extensions: [servers()],
            guests: { answers: () => ({ errors: '', exit: 0, output: '' }) },
        });
        const enabled = [];
        for (const name of ['dev', 'lab']) {
            const [exit] = await on.run('servers', 'enable', '--on', name, '--confirm', name);
            enabled.push(exit);
        }

        // When - they are listed with no machine named, then of lab
        const before = on.asked.length;
        const [, all] = await on.run('servers', 'list');
        const [, one] = await on.run('servers', 'list', '--on', 'lab');

        // Then - the first names both, the second lab alone, and lab was not started for it
        expect(enabled).toStrictEqual([0, 0]);
        expect(namesIn(all)).toStrictEqual(['dev', 'lab']);
        expect(namesIn(one)).toStrictEqual(['lab']);
        expect(on.asked.slice(before).filter(([verb]) => verb === 'run')).toStrictEqual([]);
    });
});
