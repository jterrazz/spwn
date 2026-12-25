import { background } from '@spwn/core/kernel/confirmation/context';
import { inProcess } from '@spwn/core/kernel/record/process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { cleared } from '../../../__tests__/__setup__/ground.ts';
import { laidOut } from '../../../__tests__/__setup__/laid.ts';
import { program } from '../../../program.ts';

const context = background();
const encoder = new TextEncoder();

// value: what ships, in the two forms a plugin takes.
const store = new Map(
    Object.entries({
        'plugins/tool.yaml': "kind: plugin\nsummary: 'Tool.'\n",
        'plugins/tool/scripts/install.sh': 'echo tool\n',
        'plugins/shell/plugin.yaml': "kind: plugin\nsummary: 'Shell.'\n",
        'plugins/shell/files/rc': 'rc\n',
    }).map(([path, text]) => [path, encoder.encode(text)] as const),
);

// value: a project the store is copied into, whose folder refuses to be written the file of that name, once.
async function world(refusing = '') {
    const { grounds } = await laidOut(store);
    const { files } = grounds;
    let left = 1;
    const failing: typeof files = async (root) => {
        const opened = await files(root);
        const { write } = opened;
        return Object.defineProperty(opened, 'write', {
            value: async (...args: Parameters<typeof write>) => {
                if (args[1] === refusing && left > 0) {
                    left -= 1;
                    throw new Error('disk full');
                }
                await write.apply(opened, args);
            },
        });
    };
    const { calls } = program({ ...grounds, files: failing }).beside({ shelf: inProcess() });
    const copy = calls.find((one) => one.meta().name === 'library.copy');
    if (copy === undefined) {
        throw new Error('no library.copy');
    }
    return {
        copy: async (name: string, to: string) =>
            await copy
                .invoke(context, JSON.stringify({ name, 'new-name': to }))
                .then(() => 'copied')
                .catch(String),
        project: grounds.project,
    };
}

function tree(root: string): readonly string[] {
    return readdirSync(root, { recursive: true, withFileTypes: true })
        .filter((one) => one.isFile())
        .map((one) => join(one.parentPath, one.name).slice(root.length + 1))
        .toSorted();
}

afterEach(cleared);

describe('copied', () => {
    test('a copy lays the manifest and its companions through the door, in either form, with nothing aside', async () => {
        // Given - an empty project
        const { copy, project } = await world();

        // Then - both copies are whole, byte for byte
        expect([await copy('@spwn/tool', 'mine'), await copy('@spwn/shell', 'rc')]).toStrictEqual([
            'copied',
            'copied',
        ]);
        expect(tree(project)).toStrictEqual([
            'plugins/mine.yaml',
            'plugins/mine/scripts/install.sh',
            'plugins/rc/files/rc',
            'plugins/rc/plugin.yaml',
        ]);
        expect(readFileSync(join(project, 'plugins/mine/scripts/install.sh'), 'utf8')).toBe(
            'echo tool\n',
        );
        expect(existsSync(join(project, '.library-copy'))).toBe(false);
    });

    test('a folder of the owner’s in the way refuses the copy and stays, and what a run cut short left aside is no hindrance', async () => {
        // Given - a folder at the name asked, and the remains of an earlier copy
        const { copy, project } = await world();
        mkdirSync(join(project, 'plugins/mine'), { mode: 0o700, recursive: true });
        writeFileSync(join(project, 'plugins/mine/notes'), 'his\n');
        mkdirSync(join(project, '.library-copy/scripts'), { mode: 0o700, recursive: true });
        writeFileSync(join(project, '.library-copy/scripts/install.sh'), 'half\n');

        // Then - refused as there, his file alone kept, and another name takes the whole copy
        const refused = await copy('@spwn/tool', 'mine');
        expect(refused).toContain('library.exists');
        expect(tree(project).filter((path) => path.startsWith('plugins/'))).toStrictEqual([
            'plugins/mine/notes',
        ]);
        const after = await copy('@spwn/tool', 'other');
        expect(after).toBe('copied');
        expect(readFileSync(join(project, 'plugins/other/scripts/install.sh'), 'utf8')).toBe(
            'echo tool\n',
        );
        expect(existsSync(join(project, '.library-copy'))).toBe(false);
    });

    test('a manifest that cannot be written beside its folder takes the folder back, and the same copy then lands', async () => {
        // Given - a project whose disk refuses the manifest, written last
        const { copy, project } = await world('plugins/mine.yaml');

        // When - the copy is asked twice
        const refused = await copy('@spwn/tool', 'mine');
        const between = tree(project);
        const after = await copy('@spwn/tool', 'mine');

        // Then - nothing of the first is left, and the second is whole
        expect([refused === 'copied', between, after]).toStrictEqual([false, [], 'copied']);
        expect(tree(project)).toStrictEqual([
            'plugins/mine.yaml',
            'plugins/mine/scripts/install.sh',
        ]);
    });
});
