import { background } from '@spwn/core/kernel/confirmation/context';

import { errInvalid } from '../../../../contract/ports.ts';
import type { Folder } from '../../../../contract/ports.ts';
import { sub } from '../../../domain/filesystem.ts';
import { Doored } from '../doored.ts';

const context = background();

// value: a door that says every path it is asked, and holds one file, `plugins/git.yaml`.
function asking(asked: string[]): Folder {
    return {
        create: async (_context, name) => {
            asked.push(`create ${name}`);
            await Promise.resolve();
        },
        createEntry: async (_context, { folder }) => {
            asked.push(`create ${folder}`);
            await Promise.resolve();
        },
        list: async (_context, folder) => {
            asked.push(`list ${folder}`);
            return await Promise.resolve(folder === 'plugins' ? ['git.yaml'] : []);
        },
        read: async (_context, name) => {
            asked.push(`read ${name}`);
            return await Promise.resolve(new TextEncoder().encode('kind: plugin\n'));
        },
        replace: async (_context, name) => {
            asked.push(`replace ${name}`);
            await Promise.resolve();
        },
    };
}

// value: the error a promise ends with, or undefined when it ends with none.
async function failure(running: Promise<unknown>): Promise<unknown> {
    try {
        await running;
        return undefined;
    } catch (error) {
        return error;
    }
}

describe('Doored', () => {
    // invariant: every path the Library reads stays inside the folder it reads: a path that climbs, is absolute, or is
    // written with an empty, `.` or `..` name is refused before the door is asked, directly or below a folder of it.
    test('a path that leaves the folder is refused, and the door is never asked', async () => {
        // Given - a folder through the door, a tree below its plugins, and paths that are no path of a tree
        const asked: string[] = [];
        const tree = new Doored(asking(asked));
        const below = sub(tree, 'plugins');
        const paths = [
            '../x',
            '/etc/passwd',
            'plugins/../../x',
            'a//b',
            './a',
            'a/',
            '',
            'plugins/./git.yaml',
        ];

        // When - each is read, listed and judged, directly and below the plugins
        const answers = [];
        for (const path of paths) {
            for (const reading of [tree, below]) {
                answers.push(
                    await failure(reading.read(context, path)),
                    await failure(reading.list(context, path)),
                    await failure(reading.stat(context, path)),
                );
            }
        }
        const found = await below.read(context, 'git.yaml');

        // Then - each is refused as no path, the door was asked nothing, and a path inside is read below its folder
        expect([
            answers.filter((one) => one !== errInvalid),
            asked,
            found.length > 0,
        ]).toStrictEqual([[], ['read plugins/git.yaml'], true]);
    });
});
