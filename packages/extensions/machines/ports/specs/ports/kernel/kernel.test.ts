import { background, newMachine, refusal } from '@spwn/core/engine/extensiontest';

import { ports } from '../../../extension.ts';
import { Ports } from '../../../internal/application/ports.ts';
import { clock } from '../../../internal/infrastructure/clock/clock.ts';

describe('kernel', () => {
    test('a Mac reports each command on its port and never borrows one from the last process', async () => {
        // Given - two processes share a port and a third has no visible command
        const box = newMachine('This Mac', ports(), 'macos').answer(
            'p1\ncnode\nn127.0.0.1:3000\nn[::1]:3000\nn*:8080\np2\ncCode Helper\nn127.0.0.1:8080\np3\nn*:9000\n',
            0,
            'lsof',
            '-nP',
            '-iTCP',
            '-sTCP:LISTEN',
            '-Fnc',
        );
        const listed = await new Ports(clock(50)).list(background(), box, { all: 'true' });

        // Then - names are distinct and scoped to their process
        expect(listed.listening.map((one) => [one.port, one.program])).toStrictEqual([
            [3000, 'node'],
            [8080, 'Code Helper, node'],
            [9000, undefined],
        ]);
    });

    test.each(['constructor', 'toString', 'freebsd', ''])(
        'a system no program is known for is unreadable, whatever its name, and its kernel is never asked: "%s"',
        async (system) => {
            // Given - facts naming a system no program lists, or none, though its uname says Linux
            const box = newMachine('box', ports(), system)
                .answer('Linux\n', 0, 'uname', '-s')
                .answer('', 0, 'ss', '-Hltn');

            // When - its listeners are read
            const said = await refusal(new Ports(clock(50)).list(background(), box, { all: '' }));

            // Then - it is unreadable, in the system's name, and nothing asked its kernel
            expect([said, box.ran.includes('uname -s')]).toStrictEqual([
                `ports.unreadable: box: no program lists the listeners of the system "${system}"`,
                false,
            ]);
        },
    );

    test.each([
        ['linux', 'ss -Hltn'],
        ['macos', 'lsof -nP -iTCP -sTCP:LISTEN -Fnc'],
    ])(
        'the listeners of a machine whose facts name it %s are read by its program, its kernel never asked',
        async (system, program) => {
            // Given - a machine whose facts name its system, where nothing listens
            const box = newMachine('box', ports(), system)
                .answer('', 0, 'ss', '-Hltn')
                .answer('', 1, 'lsof', '-nP', '-iTCP', '-sTCP:LISTEN', '-Fnc');

            // When - its listeners are read
            const listed = await new Ports(clock(50)).list(background(), box, { all: 'true' });

            // Then - nothing listens, read by the program of its system, and no `uname -s` ran
            expect([
                listed.listening,
                box.ran.filter((line) => line === program || line === 'uname -s'),
            ]).toStrictEqual([[], [program]]);
        },
    );
});
