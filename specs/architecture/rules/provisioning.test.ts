import { settled } from '@spwn/test/double';
import { readdirSync, rmSync } from 'node:fs';

import { heldFolder } from '../../../packages/test/run/folder.ts';
import { machineFile } from '../__setup__/rules/provisioning.ts';

describe('provisioning', () => {
    afterEach(settled);

    test('the process of the provisioning cases leaves nothing in the temporary folder it was handed', () => {
        // Given - an empty temporary folder, and no case of its own to try
        const handed = heldFolder('provisioning-');

        // When - the process runs as the ledger starts it
        const ran = Bun.spawnSync([process.execPath, machineFile], {
            env: { ...process.env, TMPDIR: handed },
            stderr: 'pipe',
            stdin: new TextEncoder().encode('[]'),
            stdout: 'pipe',
        });
        const left = readdirSync(handed);
        rmSync(handed, { force: true, recursive: true });

        // Then - it answered, and what it made is gone with it
        expect([ran.stderr.toString(), ran.stdout.toString()]).toStrictEqual(['', '[]']);
        expect(left).toStrictEqual([]);
    });
});
