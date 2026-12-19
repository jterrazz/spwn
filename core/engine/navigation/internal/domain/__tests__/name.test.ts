import { named, parsed } from '../name.ts';

describe('name', () => {
    test('testANameIsTakenApartAsItWasWritten', () => {
        // Given - the name the tree writes of a page of a machine, and names it never writes
        const name = named('dev', 'disk');
        const strangers = [
            '',
            'machine',
            'machine/dev',
            'agent/dev/disk',
            'machine//disk',
            'machine/dev/',
            'machine/dev/disk/more',
        ];

        // When - each is taken apart
        const read = parsed(name);
        const known = strangers.filter((one) => parsed(one)[2]);

        // Then - the name is read as it was written, and nothing else is one
        expect(name).toBe('machine/dev/disk');
        expect(read).toStrictEqual(['dev', 'disk', true]);
        expect(known).toStrictEqual([]);
    });
});
