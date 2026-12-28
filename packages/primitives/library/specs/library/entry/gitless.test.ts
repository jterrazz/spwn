import { Program } from '@spwn/core/kernel/command/command';
import { background } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';

import { Mapped } from '../../../__tests__/library/filesystem.adapter.ts';
import { compose } from '../../../composition.ts';
import { errNoFolder, errNoGit } from '../../../contract/ports.ts';
import type { Clone, Folder, Git, Kept } from '../../../contract/ports.ts';

const context = background();
const address = 'https://github.com/acme/fleet.git';
const commit = 'a'.repeat(40);

const refused = async (): Promise<never> => await Promise.reject(errNoGit);

// value: git on a Mac whose only one is the stand-in for Apple's developer tools: each run ends the same way.
const clone: Clone = { blob: refused, entries: refused, head: refused, origin: refused };
const git: Git = {
    changed: refused,
    checkout: refused,
    clone: refused,
    fetch: refused,
    head: refused,
    status: refused,
};

// value: a project that holds nothing.
const nothing = async (): Promise<never> => await Promise.reject(errNoFolder);
const empty: Folder = { create: nothing, createEntry: nothing, list: nothing, read: nothing };

const followed: readonly Kept[] = [
    { address, clone: '/work/fleet', commit, folder: '', name: 'own' },
    { address, commit, folder: '', name: 'team' },
];

describe('gitless', () => {
    // invariant: a source no git could read is never said to be wrong itself: neither its address, its rights nor its
    // clone is told to be mended, and the one step told is the one that brings a git.
    test.each([
        ['sources add new --clone /work/new', 'new'],
        [`sources add new ${address}`, 'new'],
        ['sources update own', 'own'],
        ['sources update team', 'team'],
        ['library show @own/fmt', 'own'],
    ])('testAMacWithNoGitSaysSo %s', async (words, name) => {
        // Given - two sources followed, one a clone, on a Mac with no git Spwn can use
        const library = compose({
            clone,
            copies: { at: '/copies', open: nothing },
            git,
            open: nothing,
            project: empty,
            root: '/project',
            shipped: new Mapped(),
            sources: {
                follow: async () => {
                    await Promise.reject(new Error('nothing is followed'));
                },
                forget: async () => {
                    await Promise.resolve();
                },
                get: async (_context, asked) => {
                    const held = followed.find((one) => one.name === asked);
                    return await Promise.resolve([
                        held ?? { address: '', commit: '', folder: '', name: '' },
                        held !== undefined,
                    ]);
                },
                list: async () => await Promise.resolve(followed),
            },
        });

        // When - the source is asked for
        const program = new Program({ calls: library.calls, name: 'spwn' });
        const failed = await program
            .answer(context, words.split(' '), () => undefined)
            .then(() => undefined)
            .catch(from);

        // Then - the Mac is said to hold no Git, with the one step that brings one, and nothing else is blamed
        expect(failed?.error()).toBe(`library.unreadable: ${name}`);
        expect([failed?.mode.when, failed?.mode.repair]).toStrictEqual([
            'this Mac has no Git that Spwn can use, so nothing of the source was read',
            "install Apple's developer tools with `xcode-select --install`, then run it again; Homebrew's Git does as well",
        ]);
    });
});
