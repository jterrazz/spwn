import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import { createSystem, realKernel } from '../../../../../system/composition.ts';
import { fileConfiguration, file as named } from '../configuration.ts';

const made: string[] = [];

afterEach(() => {
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// value: the configuration of a project folder of the proof's own, through the door, its file holding `says`, or no
// file when `says` is empty.
async function project(says: string): Promise<ReturnType<typeof fileConfiguration>> {
    const temporary = realpathSync(tmpdir());
    const root = mkdtempSync(join(temporary, 'configuration-'));
    made.push(root);
    if (says !== '') {
        writeFileSync(join(root, named), says, { mode: 0o644 });
    }
    const told = await createSystem(kernel).opened(join(root, 'state'), root);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    const files = await told.local.files(root);
    return fileConfiguration(files);
}

// value: what reading the file says: its sections, or the sentence that refused it.
async function readOf(says: string): Promise<string> {
    const source = await project(says);
    try {
        const sections = await source.file(background());
        return JSON.stringify([...sections].map(([name, keys]) => [name, [...keys]]));
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('configuration', () => {
    test('testTheProcessReadsItsConfiguration', async () => {
        // Given - a project with no file, and one whose file holds the section `engine` with `hypervisor: stub`
        const none = await readOf('');
        const written = await readOf('engine:\n    hypervisor: stub\n');

        // When - the configuration is read as the process reads it
        const source = await project('');

        // Then - no file is no section, a file is its sections each its keys as written, and no variable is read
        expect(none).toBe('[]');
        expect(written).toBe('[["engine",[["hypervisor","stub"]]]]');
        expect(Object.keys(source)).toStrictEqual(['file']);
    });

    test.each(['- engine\n', 'engine: [stub]\n', 'engine:\n    hypervisor: [unclosed\n'])(
        'a file that is not sections of keys is refused, naming the file: %j',
        async (says) => {
            // Given - a project whose file is not sections of keys
            const read = readOf(says);

            // When - the configuration is read
            const refused = await read;

            // Then - it is refused whole, naming the file
            expect(refused.startsWith('configuration.yaml is not sections of keys: ')).toBe(true);
        },
    );
});
