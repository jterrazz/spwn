import { provedBy } from '../../../contract/hypervisor.ts';

const kept = ['a1', '16777233', '40', '16777233', '41'].join('/');

describe('proved', () => {
    test.each([
        ['the same guest', kept, 'same'],
        [
            'the same guest on a volume the system numbered again',
            'a1/16777240/40/16777240/41',
            'same',
        ],
        ['a guest with another mark', 'b2/16777233/40/16777233/41', 'other'],
        [
            'a copy of the folder, or one restored from a backup',
            'a1/16777233/90/16777233/91',
            'unproved',
        ],
        ['the same folder with another disk', 'a1/16777233/40/16777233/91', 'unproved'],
        ['a guest that says no identity', '', 'unproved'],
    ] as const)('%s', (_, now, said) => {
        // Given - the identity kept of the guest Spwn made
        const read = [provedBy(kept, now), provedBy(now, kept)];

        // Then - only another mark is surely another guest
        expect(read).toStrictEqual([said, said]);
    });

    test.each([
        ['the same numbers and instant', `${kept}/70`, `${kept}/70`, 'same'],
        ['the numbers of a disk made at another instant', `${kept}/70`, `${kept}/80`, 'unproved'],
        ['an instant that can no longer be read', `${kept}/70`, kept, 'unproved'],
        ['a record of an earlier version, which kept no instant', kept, `${kept}/70`, 'same'],
    ] as const)('%s', (_, was, now, said) => {
        // Given - an identity kept with the instant its disk was made, or without
        const read = provedBy(was, now);

        // Then - a number the file system gave again is not taken for the disk
        expect(read).toBe(said);
    });

    test('nothing kept proves nothing', () => {
        // Given - a record with no identity
        const read = [provedBy('', kept), provedBy('', '')];

        // Then - no guest is taken for it
        expect(read).toStrictEqual(['unproved', 'unproved']);
    });
});
