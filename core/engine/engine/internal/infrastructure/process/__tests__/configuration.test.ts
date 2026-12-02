import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import { createSystem, realKernel } from '../../../../../system/composition.ts';
import { configurationSuite } from '../../../../specs/__setup__/configuration.ts';
import { file as named, fileConfiguration } from '../configuration.ts';

const made: string[] = [];

afterEach(() => {
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// value: the files of a project folder of the proof's own, through the door.
async function project(says: string): Promise<ReturnType<typeof fileConfiguration>> {
    const root = mkdtempSync(join(realpathSync(tmpdir()), 'configuration-'));
    made.push(root);
    if (says !== '') {
        writeFileSync(join(root, named), says, { mode: 0o644 });
    }
    const told = await createSystem(kernel).opened(join(root, 'state'), root);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    return fileConfiguration(await told.local.files(root));
}

describe('testTheProcessReadsItsConfiguration', () => {
    configurationSuite(async (written) => await project(written ? 'engine:\n    hypervisor: stub\n' : ''));

    test('a file that is not sections of keys is refused, naming the file', async () => {
        for (const says of ['- engine\n', 'engine: [stub]\n', 'engine:\n    hypervisor: [unclosed\n']) {
            const source = await project(says);
            let refused = '';
            try {
                await source.file(background());
            } catch (error) {
                refused = error instanceof Error ? error.message : String(error);
            }
            expect([says, refused.startsWith('configuration.yaml is not sections of keys: ')]).toEqual([says, true]);
        }
    });
});
