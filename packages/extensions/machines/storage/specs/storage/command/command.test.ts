import { conformances, manifest, newMachine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/test/double';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { cleared, scratch } from '../../../__tests__/storage/homes.ts';
import { storage } from '../../../extension.ts';

const extensionFile = join(import.meta.dir, '..', '..', '..', 'extension.yaml');

const home = '/home/admin';
const npm = '.npm/_cacache';
const xcode = 'Library/Developer/Xcode/DerivedData';

const there = process.cwd();

describe('command', () => {
    afterEach(settled);

    afterAll(() => {
        process.chdir(there);
        cleared();
    });

    test('the extension writes the extension.yaml beside it, byte for byte: its grants, its plans and its far commands are what the file says', () => {
        // Given - the extension, and the file its owner reads

        // Then - the manifest the core writes of it is the file
        expect(manifest(storage())).toBe(readFileSync(extensionFile, 'utf8'));
    });

    test('testTheExtensionConformsToTheAPI: every concept of the API the extension gives holds', async () => {
        // Given - the extension
        const e = storage();

        // When - each concept of the API is judged
        const refused: string[] = [];
        for (const [name, refusals] of conformances(e)) {
            for (const sentence of await refusals()) {
                refused.push(`${name}: ${sentence}`);
            }
        }

        // Then - none is refused
        expect(refused).toStrictEqual([]);
    });

    test('testStorageShowAnswersTheReadThroughItsCommand: the command the core derives answers the read, with the real adapter over a project folder', async () => {
        // Given - a project folder that keeps one image of 2 MB, and a machine whose home keeps the caches
        const project = scratch();
        mkdirSync(join(project, '.spwn', 'images'), { recursive: true });
        writeFileSync(
            join(project, '.spwn', 'images', 'base.img'),
            new Uint8Array(2 * 1024 * 1024),
        );
        process.chdir(project);
        const dev = newMachine('dev', storage(), 'linux')
            .answer(
                'Filesystem     1024-blocks      Used Available Capacity Mounted on\n/dev/vda1         30298176   4862140  25436036      17% /\n',
                0,
                'df',
                '-Pk',
                '/',
            )
            .answer(`${home}\n`, 0, 'printenv', 'HOME')
            .answer(
                {
                    errors: `du: cannot read directory '${home}/${xcode}': Permission denied\n`,
                    output: `4\t${home}/${xcode}\n`,
                },
                1,
                '/usr/bin/du',
                '-skPx',
                `${home}/${xcode}`,
            )
            .answer(`3072\t${home}/${npm}\n`, 0, '/usr/bin/du', '-skPx', `${home}/${npm}`)
            .answer(`5120\t${home}/.cache\n`, 0, '/usr/bin/du', '-skPx', `${home}/.cache`);

        // When - storage show is asked on it
        const answered = await dev.command('storage', 'show', '--on', 'dev');

        // Then - it answers the read, the image counted
        expect(answered).toStrictEqual([
            0,
            '{"machine":"dev","used":4748,"free":24839,"images":2,"rebuilt":[{"plugin":"npm","goes":"npm cache","size":3},{"plugin":"every program","goes":"the whole .cache","size":5}],"unread":[{"folder":"Library/Developer/Xcode/DerivedData","why":"unreadable"}],"volume":"/dev/vda1"}\n',
            '',
        ]);
    });
});
