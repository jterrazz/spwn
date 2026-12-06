import { example } from '@spwn/extensions/example';
import { settled } from '@spwn/test/double';
import { join } from 'node:path';

import type { Besides } from '../../../core.ts';
import { strict } from '../../../extension/strict.ts';
import { plan } from '../../../machine/machinefile/contract/documents.ts';
import { lay } from '../__setup__/laid.ts';
import { fleet, released } from '../__setup__/machines.ts';

const encoder = new TextEncoder();

// value: the Library a program hands the core, over the files of a shared source `@studio` as its pinned commit
// holds them; a proof moves the source by changing them, as `sources update` moves the commit its record holds.
function sourceOf(held: Map<string, string>): () => Besides {
    return () => ({
        library: async (_context, name) => {
            const raw = held.get(name);
            return await Promise.resolve([encoder.encode(raw ?? ''), raw !== undefined] as const);
        },
    });
}

function digestOf(said: string): string {
    return strict(said, plan).digest;
}

afterEach(settled);

describe('sourced', () => {
    afterEach(released);

    // invariant: the composed core hands the Machinefile the Library the program composed beside it, so a machine
    // follows a file of a shared source by its Library name and a file of the project extends one; a source moved
    // under a followed machine moves its plan's digest, and the plan shown before is refused, nothing run (plan
    // amendment 187, MF-2b).
    test('a machine of the composed core follows a shared Machinefile, and a source that moves changes the digest of its plan', async () => {
        // Given - the composed core over a Library whose `@studio/dev` says `ours`, and a project file that extends it
        const held = new Map([
            ['@studio/dev', "kind: machinefile\nsummary: 'Dev.'\nexample: ours\n"],
        ]);
        const on = await fleet([{ name: 'dev', running: true }], {
            besides: sourceOf(held),
            extensions: [example()],
        });
        lay(join(on.project, 'Machinefile'), "extends: '@studio/dev'\n");

        // When - dev follows and plans the shared file, plans the project's, the source moves, dev applies the old plan
        const followed = await on.run('machinefile', 'follow', '--on', 'dev', '@studio/dev');
        const [, before] = await on.run('machinefile', 'plan', '--on', 'dev');
        const [, own] = await on.run('machinefile', 'plan', '--on', 'dev', 'Machinefile');
        held.set('@studio/dev', "kind: machinefile\nsummary: 'Dev.'\nexample: theirs\n");
        const [, after] = await on.run('machinefile', 'plan', '--on', 'dev');
        const stale = await on.run(
            'machinefile',
            'apply',
            '--on',
            'dev',
            '--seen',
            digestOf(before),
            '--yes',
        );

        // Then - both plans read the shared file, the digest moved with the source, and the stale plan ran nothing
        expect([
            followed[0],
            before.includes('"file":"@studio/dev"'),
            before.includes('say ours'),
        ]).toStrictEqual([0, true, true]);
        expect(own).toContain('say ours');
        expect([after.includes('say theirs'), digestOf(after) === digestOf(before)]).toStrictEqual([
            true,
            false,
        ]);
        expect([stale[0], stale[2].startsWith('machinefile.plan-changed')]).toStrictEqual([
            2,
            true,
        ]);
    });

    // invariant: what a followed file declares under a key, read by the bricks that own one, is read from the Library
    // the program composed when the file is a Library name: the switches of a shared file hold an extension off.
    test('the switches a followed shared Machinefile declares are read from the Library', async () => {
        // Given - the composed core over a Library whose `@studio/dev` turns example off, which dev follows
        const held = new Map([
            ['@studio/dev', "kind: machinefile\nsummary: 'Dev.'\nextensions:\n    example: off\n"],
        ]);
        const on = await fleet([{ name: 'dev', running: true }], {
            besides: sourceOf(held),
            extensions: [example()],
        });
        const followed = await on.run('machinefile', 'follow', '--on', 'dev', '@studio/dev');

        // When - the owner turns on what the shared file turns off
        const said = await on.run('extensions', 'on', 'example', '--machine', 'dev');

        // Then - dev follows it, and the file holds the switch, by its Library name
        expect([followed[0], followed[2], said]).toStrictEqual([
            0,
            '',
            [2, '', 'engine.declared: @studio/dev: example: on'],
        ]);
    });
});
