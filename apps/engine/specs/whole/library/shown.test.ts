import { chmodSync, renameSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';

import { fileOf, fleetOf, refusedBy } from '../../../__tests__/support/fleet.ts';
import { cleared } from '../../../__tests__/support/ground.ts';

afterEach(cleared);

const file = 'machinefiles/dev.yaml';
const name = '@fleet/dev';

// value: what a person does to a file or its folder, and the code the Library refuses the read with.
const states: readonly (readonly [string, string, (root: string) => void])[] = [
    [
        'a file others may write',
        'library.folder-foreign',
        (root) => {
            chmodSync(join(root, file), 0o664);
        },
    ],
    [
        'a file nobody may read',
        'library.unreadable',
        (root) => {
            chmodSync(join(root, file), 0o000);
        },
    ],
    [
        'a file that is a link',
        'library.folder-foreign',
        (root) => {
            renameSync(join(root, file), join(root, 'dev.yaml'));
            symlinkSync(join(root, 'dev.yaml'), join(root, file));
        },
    ],
    [
        'a folder others may write',
        'library.folder-foreign',
        (root) => {
            chmodSync(root, 0o775);
        },
    ],
    [
        'a folder that moved',
        'library.unreadable',
        (root) => {
            renameSync(root, `${root}-moved`);
        },
    ],
];

describe('shown', () => {
    test.each(states)(
        '%s is refused with the repair the Library gives',
        async (_what, code, done) => {
            // Given - the program as it ships, over a shared folder in that state
            const { fleet, root } = await fleetOf({ [file]: fileOf('') });
            done(root);

            // When - the file is asked as a Machinefile, and as a file of the Library
            const shown = await refusedBy(fleet, 'machinefile.show', { machinefile: name });
            const held = await refusedBy(fleet, 'library.show', { name });
            await fleet.forget();

            // Then - both say the same, and neither asks for a report
            expect(shown).toMatchObject({ code });
            expect(shown).toStrictEqual(held);
            expect(JSON.stringify(shown)).not.toContain('report');
        },
        20_000,
    );

    test('a name whose source is mistyped says the source is unknown', async () => {
        // Given - the program as it ships, with the source fleet
        const { fleet } = await fleetOf({ [file]: fileOf('') });

        // When - a file is asked of flet, and one fleet does not hold
        const mistyped = await refusedBy(fleet, 'machinefile.show', { machinefile: '@flet/dev' });
        const missing = await refusedBy(fleet, 'machinefile.show', { machinefile: '@fleet/deb' });
        await fleet.forget();

        // Then - the first says the source, the second the file, and both where to read the names
        expect(mistyped).toMatchObject({
            code: 'machinefile.no-file',
            repair: expect.stringContaining('sources list') as unknown,
            says: expect.stringContaining('library.no-source') as unknown,
        });
        expect(missing).toMatchObject({
            code: 'machinefile.no-file',
            says: expect.stringContaining('library.no-file') as unknown,
        });
    }, 20_000);
});
