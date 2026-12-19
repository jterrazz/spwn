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
// file when `says` is empty, read for the user `uid`, this process's own when none is given.
async function project(
    says: string,
    uid: number = kernel.self.uid,
): Promise<ReturnType<typeof fileConfiguration>> {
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
    return fileConfiguration(files, uid);
}

// value: what reading the file says: its sections, or the sentence that refused it.
async function readOf(says: string, uid?: number): Promise<string> {
    const source = await project(says, uid);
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

    test('a file that is not the user the engine runs as is refused whole, naming its owner, and none of it is read', async () => {
        // Given - a project whose file holds a section, this process's own file, read for another user
        const another = kernel.self.uid + 1;

        // When - the configuration is read for that user
        const refused = await readOf('engine:\n    hypervisor: stub\n', another);

        // Then - it is refused, naming the file, its owner and the user the engine runs as
        expect(refused).toBe(
            `configuration.yaml is not the engine's: it belongs to the user ${String(kernel.self.uid)}, and the engine runs as ${String(another)}`,
        );
    });

    test.each([
        [String.raw`"a\x1bb": [x]`, String.raw`the section "a\u001bb" is not a map of keys`],
        [String.raw`"a\nb": [x]`, String.raw`the section "a\nb" is not a map of keys`],
        [
            `engine:\n    ${String.raw`"k\e\n"`}: [x]`,
            String.raw`"engine"."k\u001b\n" holds a list or a map, where a key holds a value`,
        ],
    ])(
        'a refusal quotes the name it says, its escapes and its ends of line written as text: %j',
        async (says, told) => {
            // Given - a file whose section or key is named with an escape or an end of line, and holds no keys
            const read = readOf(says);

            // When - the configuration is read
            const refused = await read;

            // Then - the refusal quotes the name, so no escape and no end of line of the file reaches what tells it
            expect(refused).toBe(`configuration.yaml is not sections of keys: ${told}`);
        },
    );
});
