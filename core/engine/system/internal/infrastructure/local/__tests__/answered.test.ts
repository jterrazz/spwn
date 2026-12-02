import { constants } from 'node:os';

import { numbering } from '../answered.ts';

describe('answered', () => {
    test('an error the system numbers keeps its number and its word', () => {
        // Given - a numbering, and an error coded as the system numbers it
        const { named, numbered } = numbering();
        const errno = numbered({ code: 'ENOENT' });

        // Then - its number is the system's, named back by its code
        expect([errno, named(errno)]).toStrictEqual([constants.errno.ENOENT, 'ENOENT']);
    });

    test('an error coded in words the system does not number is named by its code, never as another error', () => {
        // Given - a numbering, and two errors coded in words of the runtime's own, one of them met twice
        const { named, numbered } = numbering();
        const first = numbered({ code: 'ERR_DLOPEN_FAILED' });
        const second = numbered({ code: 'ERR_SOCKET_CLOSED' });
        const again = numbered({ code: 'ERR_DLOPEN_FAILED' });

        // Then - each is named by the code it was thrown with, and one code keeps one number
        expect([named(first), named(second), again === first]).toStrictEqual([
            'ERR_DLOPEN_FAILED',
            'ERR_SOCKET_CLOSED',
            true,
        ]);
    });

    test('an error with no code is named as one the system did not name', () => {
        // Given - a numbering, and an error thrown with no code
        const { named, numbered } = numbering();
        const errno = numbered(new Error('lost'));

        // Then - it is named as such, never as an input or output error
        expect(named(errno)).toBe('an error the system did not name');
    });
});
