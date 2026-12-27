import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { settled, systemOf, ubuntu } from '@spwn/core/engine/extensiontest/systems';
import { servers } from '@spwn/extensions/servers';

const enable = ['servers', 'enable', '--on', 'web', '--confirm', 'web'] as const;

// value: an Ubuntu machine that answers.
const web = (): Machine => newMachine('web', servers()).on(systemOf(ubuntu));

async function listed(machine: Machine): Promise<string> {
    const [, answered] = await machine.command('servers', 'list', '--on', 'web');
    return answered;
}

describe('filed', () => {
    afterEach(settled);

    test('testADisableByTheFileTakesTheYesAlone: it takes back the yes of a server its file marks, and changes nothing once no file does', async () => {
        // Given - a server its file marks, and one whose own switch is on while no file says anything of it any more
        const filed = web().follows('Machinefile', true);
        const unfiled = web();
        await filed.command(...enable);
        await unfiled.command(...enable);
        const before = await listed(unfiled);
        const disable = ['servers', 'disable', '--on', 'web', '--by-file', '--yes'] as const;

        // When - each is let go by its file
        const [, freed] = await filed.command(...disable);
        const refused = await unfiled.command(...disable);

        // Then - the first is a server nobody keeps running, and the second is still one that is kept
        expect([
            freed.includes('"server":true') && freed.includes('"kept":"unapproved"'),
            refused,
            before.includes('"kept":"kept"'),
            await listed(unfiled),
        ]).toStrictEqual([true, [2, '', 'servers.not-by-file: web'], true, before]);
    });
});
