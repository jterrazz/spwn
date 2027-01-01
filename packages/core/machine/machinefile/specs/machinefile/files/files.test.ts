import { settled } from '@spwn/test/double';
import { chmodSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import type { Machine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import { remember } from '../../../../../extension/bind.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import { strict } from '../../../../../extension/strict.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import {
    digest,
    fails,
    greeting,
    machineOf,
    named,
    projectOf,
    tools,
    updateDigest,
    words,
} from '../../../__tests__/machinefile/proofs.ts';
import { compose, declared, resolved } from '../../../composition.ts';
import { follows, plan } from '../../../contract/documents.ts';
import { noFile, unreadable } from '../../../contract/modes.ts';

// value: every file below a folder, by its path from it, as its mode and its bytes.
function laid(home: string): Readonly<Record<string, string>> {
    const files: Record<string, string> = {};
    for (const entry of readdirSync(home, { recursive: true, withFileTypes: true })) {
        const at = join(entry.parentPath, entry.name);
        if (entry.isFile()) {
            files[relative(home, at)] =
                `${(statSync(at).mode % 0o1000).toString(8)} ${readFileSync(at, 'utf8')}`;
        }
    }
    return files;
}

async function refusal(read: () => Promise<unknown>): Promise<string> {
    try {
        await read();
        return '';
    } catch (error) {
        return fails(error);
    }
}

describe('files', () => {
    afterEach(settled);

    test('testAFileIsWhatItsChainOfFilesResolvesTo: a key comes from the file, else from what it extends, or the chain is refused', async () => {
        // Given - a project of chains: one that resolves, one alike, one split, a loop, a line too deep, a lost file
        const chain: Record<string, string> = {
            'base.yaml': 'greeting: base\nwords: [a]\n',
            'mid.yaml': 'extends: base.yaml\ngreeting: mid\n',
            'side.yaml': 'extends: base.yaml\n',
            'top.yaml': 'extends: [mid.yaml, side.yaml]\nwords: [b]\n',
            'same1.yaml': 'greeting: same\n',
            'same2.yaml': 'greeting: same\n',
            'alike.yaml': 'extends: [same1.yaml, same2.yaml]\n',
            'left.yaml': 'greeting: left\n',
            'right.yaml': 'greeting: right\n',
            'split.yaml': 'extends: [left.yaml, right.yaml]\n',
            'l1.yaml': 'extends: l2.yaml\n',
            'l2.yaml': 'extends: l1.yaml\n',
            'lost.yaml': 'extends: gone.yaml\n',
            'odd.yaml': 'extends: {a: b}\n',
            'd9.yaml': 'greeting: deep\n',
        };
        for (let at = 0; at < 9; at += 1) {
            chain[`d${String(at)}.yaml`] = `extends: d${String(at + 1)}.yaml\n`;
        }
        const project = await projectOf(chain);
        const dev = machineOf('dev', compose(project.files, [greeting, words], undefined));
        const planOf = async (file: string): Promise<readonly [number, string, string]> =>
            await dev.command('machinefile', 'plan', '--on', 'dev', file);

        // When - each file is planned
        const [top, alike] = [await planOf('top.yaml'), await planOf('alike.yaml')];
        const refused = [];
        for (const file of ['split.yaml', 'l1.yaml', 'd0.yaml', 'lost.yaml', 'odd.yaml']) {
            refused.push(await planOf(file));
        }

        // Then - the chains that resolve plan their keys, each refused one says why, and nothing ran
        expect([strict(top[1], plan).steps, strict(alike[1], plan).steps]).toStrictEqual([
            [
                { key: 'greeting', does: 'say mid to dev', run: 'say mid' },
                { key: 'words', does: 'say b', run: 'say b' },
            ],
            [{ key: 'greeting', does: 'say same to dev', run: 'say same' }],
        ]);
        expect(refused).toStrictEqual([
            [
                2,
                '',
                'machinefile.bad-extends: left.yaml and right.yaml give greeting differently, and neither extends the other',
            ],
            [2, '', 'machinefile.bad-extends: a loop: l1.yaml -> l2.yaml -> l1.yaml'],
            [2, '', 'machinefile.bad-extends: d8.yaml: a line deeper than 8 files'],
            [2, '', 'machinefile.no-file: gone.yaml'],
            [
                2,
                '',
                'machinefile.bad-file: odd.yaml: extends names a file of the project, or a list of them, by their paths',
            ],
        ]);
        expect(dev.ran).toStrictEqual([]);
    });

    test('testAFileIsReadFromTheLibraryByItsNameAndFromTheProjectByItsPath: a Library name from the Library alone, a path from the project alone', async () => {
        // Given - a project with `dev` and `machines/dev.yaml`, and a Library with `@studio/dev`, `dev` and a plugin
        const project = await projectOf({
            dev: 'plugins: [node]\n',
            'machines/dev.yaml': 'plugins: [git]\n',
        });
        const held = new Map([
            [
                '@studio/dev',
                "kind: machinefile\nsummary: 'A machine of the studio.'\nplugins: [mise]\n",
            ],
            ['dev', "kind: machinefile\nsummary: 'Mine.'\nplugins: [bun]\n"],
            ['@spwn/git', "kind: plugin\nsummary: 'Git.'\n"],
        ]);
        const read = resolved(project.files, async (_context, name) => {
            const raw = held.get(name);
            return await Promise.resolve([
                new TextEncoder().encode(raw ?? ''),
                raw !== undefined,
            ] as const);
        });

        // When - each word is read
        const found = [];
        for (const word of ['@studio/dev', 'dev', 'machines/dev.yaml', './machines/dev.yaml']) {
            found.push([...(await read(background(), word))]);
        }
        const plugin = await refusal(async () => await read(background(), '@spwn/git'));
        const none = await refusal(async () => await read(background(), '@studio/none'));
        const unread = resolved(project.files, undefined);
        const noLibrary = await refusal(async () => await unread(background(), 'dev'));

        // Then - each is read where its word says, its Library words left out and a bare plugin of a source that source's own; another kind and a name no Library holds are refused
        expect(found).toStrictEqual([
            [['plugins', '["@studio/mise"]']],
            [['plugins', '["bun"]']],
            [['plugins', '["git"]']],
            [['plugins', '["git"]']],
        ]);
        expect([
            plugin.includes('kind: machinefile'),
            none.startsWith(noFile.code),
            noLibrary.startsWith(noFile.code),
        ]).toStrictEqual([true, true, true]);
    });

    // invariant: the file an image is built from, named by a path, is read below the project's folder `machines/`
    // alone: a path that climbs, is absolute, hides a step or lies outside that folder is refused before the project is
    // read, for a build as for a bake.
    test('a Machinefile an image is built from is read below the folder machines/ of the project alone', async () => {
        // Given - a project whose root and whose folder `machines/` each hold a file, read as an image build reads them
        const project = await projectOf({
            dev: 'plugins: [node]\n',
            'machines/dev.yaml': 'plugins: [git]\n',
        });
        const read = resolved(project.files, undefined);

        // When - a path inside the folder is read, then every path that leaves it
        const inside = [...(await read(background(), 'machines/dev.yaml'))];
        const outside = [];
        for (const word of [
            './dev',
            '../../etc/passwd',
            '/etc/passwd',
            'machines/../dev',
            'machines/./dev.yaml',
            'machines//dev.yaml',
            String.raw`machines\dev.yaml`,
            'machines/',
        ]) {
            outside.push(await refusal(async () => await read(background(), word)));
        }

        // Then - the file inside is read, and each path that leaves the folder is refused as no file of the project
        expect(inside).toStrictEqual([['plugins', '["git"]']]);
        expect(outside.map((said) => said.split(':')[0])).toStrictEqual(
            outside.map(() => unreadable.code),
        );
    });

    test('testAKeyReadByItsLeavesTakesEachLeafFromTheNearestFileThatWritesIt: a leaf the heir leaves is the base one, any other key whole', async () => {
        // Given - a base writing two leaves under two keys, heirs rewriting one leaf, followed by two machines
        const project = await projectOf({
            'base.yaml':
                'policy: { order: [a, b], denied: [c] }\nwhole: { order: [a, b], denied: [c] }\n',
            'heir.yaml': 'extends: base.yaml\npolicy: { order: [b] }\nwhole: { order: [b] }\n',
            'next.yaml': 'extends: heir.yaml\npolicy: { denied: [] }\n',
        });
        const part = compose(project.files, [], undefined);
        const machines = new Map<string, Machine>(
            ['dev', 'lab'].map((name) => [name, machineOf(name, part)]),
        );
        await remember(background(), named(machines, 'dev'), follows, { file: 'heir.yaml' });
        await remember(background(), named(machines, 'lab'), follows, { file: 'next.yaml' });
        const read = declared(
            project.files,
            async (_context, name) => await Promise.resolve(named(machines, name)),
        );

        // When - `policy` is read by its leaves on each machine, and `whole` as it is written
        const said = [];
        for (const machine of ['dev', 'lab']) {
            const [, policy] = await read(background(), machine, 'policy', true);
            const [, whole] = await read(background(), machine, 'whole');
            said.push(policy, whole);
        }

        // Then - each leaf of `policy` from the nearest file that writes it, `whole` from the nearest file whole
        expect(said).toStrictEqual([
            '{"denied":["c"],"order":["b"]}',
            '{"order":["b"]}',
            '{"denied":[],"order":["b"]}',
            '{"order":["b"]}',
        ]);
    });

    test('testWhatTheFileAMachineFollowsDeclaresUnderAKey: read from the real file it follows, under a key the brick never heard of', async () => {
        // Given - machines that follow nothing, the file, a file gone, a path out of the project, and an emptied follow
        const project = await projectOf({
            Machinefile: 'greeting: hello\nswitches:\n    example: off\n',
        });
        const part = compose(project.files, [], undefined);
        const machines = new Map<string, Machine>(
            ['dev', 'lab', 'moor', 'fen', 'heath'].map((name) => [name, machineOf(name, part)]),
        );
        for (const [name, file] of [
            ['lab', 'Machinefile'],
            ['moor', 'gone.yaml'],
            ['fen', '../Machinefile'],
            ['heath', ''],
        ] as const) {
            await remember(background(), named(machines, name), follows, { file });
        }
        const read = declared(
            project.files,
            async (_context, name) => await Promise.resolve(named(machines, name)),
        );

        // When - each machine is read under a key
        const said = [];
        for (const [machine, key] of [
            ['dev', 'switches'],
            ['heath', 'switches'],
            ['lab', 'switches'],
            ['lab', 'absent'],
            ['moor', 'switches'],
            ['fen', 'switches'],
        ] as const) {
            try {
                said.push([...(await read(background(), machine, key))]);
            } catch (error) {
                said.push(fails(error));
            }
        }

        // Then - each says the file, the document under the key and whether it follows one, or the file is refused
        expect(said).toStrictEqual([
            ['', '', false],
            ['', '', false],
            ['Machinefile', '{"example":"off"}', true],
            ['Machinefile', '', true],
            'machinefile.no-file: gone.yaml',
            'machinefile.unreadable: system.outside: ../Machinefile',
        ]);
    });

    test("testTheOwnersFileAndTheReleasedTreeAreTheSameBytesAfterEveryCall: the owner's file and every file of the home are the same bytes after every call", async () => {
        // Given - a home holding files of the owner's beside his own Machinefile, written by hand
        const mine =
            '# mine, kept by hand\n\ntools: [ git,   {node: {version: \'^22\'}} ]   # in my order\n\n# the word of the morning\ngreeting:    "hello"   # said each morning\n# end\n';
        const project = await projectOf({
            '.config/app/settings.json': '{"theme": "dark"}\n',
            '.ssh/config': 'Host *\n  IdentitiesOnly yes\n',
            Machinefile: mine,
        });
        chmodSync(join(project.root, '.ssh/config'), 0o600);
        const seen = laid(project.root);
        const mac = machineOf(thisMac, compose(project.files, [greeting, tools], undefined));

        // When - This Mac follows it, plans, compares, applies, updates, explains, validates, plans an image, unfollows
        const exits = [];
        for (const args of [
            ['follow', '--on', thisMac, 'Machinefile'],
            ['plan', '--on', thisMac],
            ['diff', '--on', thisMac, '--files'],
            [
                'apply',
                '--on',
                thisMac,
                '--seen',
                digest(thisMac, 'Machinefile', {
                    key: 'greeting',
                    does: `say hello to ${thisMac}`,
                    run: 'say hello',
                }),
                '--yes',
            ],
            [
                'update',
                '--on',
                thisMac,
                '--seen',
                updateDigest(thisMac, 'Machinefile', {
                    key: 'greeting',
                    does: `move hello on ${thisMac}`,
                    run: 'say hello',
                }),
                '--yes',
            ],
            ['explain', '--on', thisMac, 'tools.node'],
            ['validate', '--on', thisMac, 'Machinefile'],
            ['plan', '--on', thisMac, '--phase', 'image'],
            ['unfollow', '--on', thisMac, '--yes'],
        ]) {
            const [exit, , refused] = await mac.command('machinefile', ...args);
            exits.push(`${args[0] ?? ''} ${String(exit)} ${refused}`);
        }

        // Then - every call answered, the apply and the update ran their one step each, and every file is as it was
        expect(exits).toStrictEqual(
            [
                'follow',
                'plan',
                'diff',
                'apply',
                'update',
                'explain',
                'validate',
                'plan',
                'unfollow',
            ].map((call) => `${call} 0 `),
        );
        expect(mac.ran).toStrictEqual(['say hello', 'say hello']);
        expect(laid(project.root)).toStrictEqual(seen);
    });
});
