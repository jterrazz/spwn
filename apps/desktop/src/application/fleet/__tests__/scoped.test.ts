import { describe, expect, test } from 'vitest';

import { givenBy, giversOf, grantedSaid, lackedSaid, PROTECTED, shutSaid } from '../scoped.ts';

describe('scoped', () => {
    test('a file says in plain words what it gives, beside the name of each scope', () => {
        // Given - a file that gives all there is
        const said = givenBy({ protection: true, scopes: ['machines:manage'] });

        // Then - the words come first, and the name can be found in the file
        expect(said).toStrictEqual([
            {
                detail: 'machines:manage',
                title: 'May run commands on your other machines, create machines, and start, stop or delete the ones it made',
            },
            PROTECTED,
        ]);
    });

    test('a look, which every machine has, is no gift', () => {
        // Given - a file that gives a look alone, and no protection
        const said = givenBy({ protection: false, scopes: ['machines:view'] });

        // Then - nothing is named
        expect(said).toStrictEqual([]);
    });

    test('a scope this window has no words for is still named, each on its own', () => {
        // Given - a file of a later Spwn, with two scopes unknown here
        const said = givenBy({ protection: false, scopes: ['machines:fly', 'files:read'] });

        // Then - none is dropped, and each keeps the word the file holds
        const title = 'May ask something else of Spwn';
        expect(said).toStrictEqual([
            { detail: 'machines:fly', title },
            { detail: 'files:read', title },
        ]);
    });

    test('a scope nobody could read is never said as none', () => {
        // Given - a machine whose scope is unknown, and one given nothing
        const said = [
            grantedSaid({ protection: false, scope: 'unknown' }),
            grantedSaid({ protection: false }),
        ];

        // Then - only the second is silent
        expect(said).toStrictEqual([
            [{ detail: 'Spwn could not read it', title: 'What it may ask of Spwn is unknown' }],
            [],
        ]);
    });

    test.each([
        ['Spwn is opening it', undefined],
        [
            'its disk is full, so it has not got the program of this Spwn: free some room, then restart it',
            'Its disk is full. Free some room in it, then restart it.',
        ],
        [
            'the SSH server of the machine forbids it: `AllowTcpForwarding no` of its sshd_config',
            'Its SSH server forbids it with `AllowTcpForwarding no`. Allow it there, then wait.',
        ],
        ['a reason of a later Spwn', 'A reason of a later Spwn'],
    ])('a door shut by « %s » says what to do', (door, detail) => {
        // Given - a machine that may manage, whose door is shut
        const said = shutSaid({ door, protection: false, scope: 'machines:manage' });

        // Then - a reason that passes is silent, and one nobody knows is said as it is
        expect(said?.detail).toBe(detail);
    });

    test('a shut door is not said of a machine that was given nothing', () => {
        // Given - a machine that only looks, whose door is shut
        const said = shutSaid({ door: 'its disk is full', protection: true });

        // Then - nothing is said of it
        expect(said).toBeUndefined();
    });

    test('the files that give are named once each, and never one that gives nothing', () => {
        // Given - one file for both, a file for each, and a protection that is off
        const scopes = { from: 'team', names: ['machines:use'] };
        const all = [
            giversOf({ protection: { from: 'team', held: true }, scopes }),
            giversOf({ protection: { from: 'mine', held: true }, scopes }),
            giversOf({ protection: { from: 'mine', held: false } }),
        ];

        // Then - each is there once
        expect(all).toStrictEqual([['team'], ['team', 'mine'], []]);
    });

    test('what a machine lacked is said in words, one of a later Spwn too', () => {
        // Given - each scope, and one unknown here
        const said = ['machines:manage', 'machines:use', 'machines:view', 'files:read'].map(
            lackedSaid,
        );

        // Then - none names a scope
        expect(said).toStrictEqual([
            'It may not create or delete machines.',
            'It may only look at your other machines.',
            'It may not look at your machines.',
            'Its Machinefile does not let it.',
        ]);
    });
});
