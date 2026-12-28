import { rmSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import {
    body,
    mac,
    release,
    taken,
    textOf,
} from '../../../__tests__/hypervisor/place/mac.adapter.ts';
import { program } from '../../../__tests__/hypervisor/told.ts';
import { owned } from '../../../internal/infrastructure/tart/owned.ts';

const context = background();

describe('finder', () => {
    test.each([
        ['beside what a placing left', false],
        ['alone in the folder', true],
    ] as const)(
        'the file the Finder writes by itself, %s, stops no placing',
        async (_said, alone) => {
            // Given - a program gone, and that file where a person opened a folder
            const { folder, opening } = await mac();
            taken(folder);
            if (alone) {
                rmSync(join(folder.root, 'tart'), { recursive: true });
            } else {
                folder.lay('tart/tart.app/Contents/MacOS/.DS_Store', 'Bud1', 0o644);
            }
            folder.lay('tart/.DS_Store', 'Bud1', 0o644);

            // When - the hypervisor is opened
            await owned(context, opening, release);

            // Then - the program is the release's, and the file went with the folder it was in
            expect([textOf(folder, program), folder.there('tart/.DS_Store')]).toStrictEqual([
                body,
                false,
            ]);
        },
    );
});
