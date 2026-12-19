import { conformances, manifest } from '@spwn/core/engine/extensiontest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { activity } from '../../../extension.ts';

describe('conformance', () => {
    test('testTheExtensionConformsToTheAPI: every concept the extension meets is held, and nothing is reached that is not declared', async () => {
        // Given - the extension
        const e = activity();

        // When - each concept it meets is judged
        const refused: Record<string, readonly string[]> = {};
        for (const [name, refusals] of conformances(e)) {
            const found = await refusals();
            if (found.length > 0) {
                refused[name] = found;
            }
        }

        // Then - none is broken
        expect(refused).toStrictEqual({});
    });

    test('testTheManifestIsTheValue: the grants, the admin plans, the home and the far commands the extension declares are what its extension.yaml says', () => {
        // Given - the extension, and the file the program lists it by
        const e = activity();
        const held = readFileSync(
            join(import.meta.dir, '..', '..', '..', 'extension.yaml'),
            'utf8',
        );

        // Then - the file is the value, and the owner's words in it are the ones the value holds
        expect(manifest(e)).toBe(held);
        expect([e.grants, e.admin, e.home]).toStrictEqual([
            ['run-on-machine'],
            undefined,
            undefined,
        ]);
        expect(held).toContain(
            '    - call: activity.show\n      on: machine\n      bare: true\n      far: true\n',
        );
    });
});
