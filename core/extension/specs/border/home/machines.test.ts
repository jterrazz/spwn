import { example } from '@spwn/extensions/example';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { newMachine, scoped } from '../../../../engine/specs/extensiontest/__setup__/suite.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import { hostFiles, thisMac } from '../../../index.ts';
import type { Extension } from '../../../index.ts';

async function said(promise: Promise<unknown>): Promise<string> {
    try {
        await promise;
        return 'answered';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

const folders: string[] = [];

describe('machines', () => {
    afterEach(() => {
        for (const folder of folders.splice(0)) {
            rmSync(folder, { force: true, recursive: true });
        }
    });

    test('(d) the home is answered for This Mac alone, though every other machine holds one', async () => {
        // Given - the specimen granted the files of the host, on This Mac and on two other machines, each homed
        const e: Extension = { ...example(), grants: [hostFiles] };
        const root = mkdtempSync(join(tmpdir(), 'border-home-'));
        folders.push(root);
        const handles = [
            scoped(e, newMachine(thisMac, e).homed(root)),
            scoped(e, newMachine('dev', e).homed(root)),
            scoped(e, newMachine('build', e).homed(root)),
        ];

        // When - each is asked for its home
        const reached = [];
        for (const handle of handles) {
            const asked = handle.home(background());
            reached.push(await said(asked));
        }

        // Then - This Mac answers, and the core refuses the home of each other machine
        expect(reached).toStrictEqual([
            'answered',
            'extension.no-home: dev',
            'extension.no-home: build',
        ]);
    });
});
