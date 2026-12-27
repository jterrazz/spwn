import { background, newMachine } from '@spwn/core/engine/extensiontest';

import { automations } from '../../../extension.ts';

describe('root', () => {
    test('testAnAutomationNeverReachesRoot: the extension declares no grant of root, so its handle refuses any admin step before a port is asked', async () => {
        // Given - a machine of the extension, whose handle is scoped by what it declares
        const machine = newMachine('mac', automations());

        // When - a plan of root is asked
        const rooted = await machine
            .root(background(), 'bootout')
            .then(() => 'answered')
            .catch((error: unknown) => (error instanceof Error ? error.message : String(error)));

        // Then - root is not granted, and nothing ran
        expect([rooted, machine.ran]).toStrictEqual([
            'extension.not-granted: automations: run-as-root',
            [],
        ]);
    });
});
