import { background, newMachine, refusal } from '@spwn/core/engine/extensiontest';

import { ports } from '../../../extension.ts';
import { Ports } from '../../../internal/application/ports.ts';
import { clock } from '../../../internal/infrastructure/clock/clock.ts';

describe('kernel', () => {
    test.each(['constructor', 'toString', 'freebsd', ''])(
        'a system no program is known for is unreadable, whatever its name, and its kernel is never asked: "%s"',
        async (system) => {
            // Given - a machine whose facts name a system no program lists the listeners of, or none, though its
            // `uname -s` would answer Linux
            const box = newMachine('box', ports())
                .says(system)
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
        ['macos', 'lsof -nP -iTCP -sTCP:LISTEN -Fn'],
    ])(
        'the listeners of a machine whose facts name it %s are read by its program, its kernel never asked',
        async (system, program) => {
            // Given - a machine whose facts name its system, where nothing listens
            const box = newMachine('box', ports())
                .says(system)
                .answer('', 0, 'ss', '-Hltn')
                .answer('', 1, 'lsof', '-nP', '-iTCP', '-sTCP:LISTEN', '-Fn');

            // When - its listeners are read
            const listed = await new Ports(clock(50)).list(background(), box, { all: 'true' });

            // Then - nothing listens, read by the program of its system, and no `uname -s` ran
            expect([listed.listening, box.ran.filter((line) => line === program || line === 'uname -s')]).toStrictEqual([
                [],
                [program],
            ]);
        },
    );
});
