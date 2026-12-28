import { settled } from '@spwn/test/double';

import type { Machine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import { defineKey } from '../../../../../extension/key.ts';
import { strict } from '../../../../../extension/strict.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import {
    greeting,
    machineOf,
    projectOf,
    shownDigest,
    words,
} from '../../../__tests__/machinefile/proofs.ts';
import { compose } from '../../../composition.ts';
import type { Library } from '../../../composition.ts';
import { plan } from '../../../contract/documents.ts';

const encoder = new TextEncoder();

// value: one text for every name, at the commit a proof moves as `sources update` would.
function pinnedLibrary(text: string, pin: { commit: string }): Library {
    return async () => await Promise.resolve([encoder.encode(text), true, pin.commit] as const);
}

async function digestOf(dev: Machine, ...file: readonly string[]): Promise<string> {
    const [, said] = await dev.command('machinefile', 'plan', '--on', dev.name(), ...file);
    return strict(said, plan).digest;
}

describe('pinned', () => {
    afterEach(settled);

    // invariant: the digest of an update sums the commit of each shared source its chain read, as a plan's does, so an
    // update shown at one commit never runs at another.
    test('a shared source that moves to a commit of the same files changes the digest of an update, and the old one runs nothing', async () => {
        // Given - dev following `@studio/dev` read at commit one, and the digest of its update there
        const project = await projectOf();
        const pin = { commit: 'a'.repeat(40) };
        const library = pinnedLibrary("kind: machinefile\nsummary: 'Dev.'\ngreeting: hello\n", pin);
        const dev = machineOf('dev', compose(project.files, [greeting, words], undefined, library));
        await dev.command('machinefile', 'follow', '--on', 'dev', '@studio/dev');
        const updateOf = async (): Promise<string> => {
            const told = await dev.command('machinefile', 'update', '--on', 'dev', '--yes');
            return shownDigest(told[2]);
        };
        const before = await updateOf();

        // When - the source moves to commit two holding the same files, and the update shown at one is run
        pin.commit = 'b'.repeat(40);
        const after = await updateOf();
        const stale = await dev.command(
            'machinefile',
            'update',
            '--on',
            'dev',
            '--seen',
            before,
            '--yes',
        );

        // Then - the digest moved with the commit alone, and the old update ran nothing
        expect(after).not.toBe(before);
        expect([stale[0], stale[2].split(':')[0], dev.ran]).toStrictEqual([
            2,
            'machinefile.plan-changed',
            [],
        ]);
    });

    // invariant: an image of a shared source is read at the commit its record holds and says it, so a plan that reads
    // the image sums that commit as it sums a Machinefile's.
    test('an image of a shared source that moves to a commit of the same files changes the digest of a plan that reads it', async () => {
        // Given - a Library holding an image, read at commit one, and a key `vm` that plans the image it is given
        const project = await projectOf();
        const pin = { commit: 'a'.repeat(40) };
        const library = pinnedLibrary("kind: image\nsummary: 'Box.'\nfrom: ubuntu\n", pin);
        const vm = defineKey({
            name: 'vm',
            wanted: wire.any(),
            plan: async () => await Promise.resolve([writes('say hi', ['say', 'hi'])]),
        });
        const dev = machineOf('dev', compose(project.files, [vm], undefined, library));
        const before = await digestOf(dev, '@studio/box');

        // When - the source moves to commit two holding the same image
        pin.commit = 'b'.repeat(40);
        const after = await digestOf(dev, '@studio/box');

        // Then - the plan's digest moved with the commit alone
        expect(after).not.toBe(before);
    });
});
