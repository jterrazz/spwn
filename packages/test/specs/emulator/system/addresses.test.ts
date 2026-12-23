import { packageData } from '../../../case/own.ts';
import { ubuntu } from '../../../double/src/held-systems.ts';
import { listen } from '../../../double/src/program.ts';
import { program } from '../../../double/src/programs/ss/program.ts';
import { settled } from '../../../double/src/settle.ts';

describe('addresses', () => {
    afterEach(settled);

    test('a listener takes an address written as Go writes it, an IPv4-mapped one included, and no other form', () => {
        // Given - addresses in the form Go's netip writes, and forms it does not
        const { state } = ubuntu(packageData()).boot({});
        const given = [
            '::ffff:1.2.3.4',
            '::1',
            '127.0.0.1',
            '::FFFF:1.2.3.4',
            '::ffff:102:304',
            '127.000.0.1',
            'fe80::1%en0',
        ];

        // Then - the first three listen, the others are no state a case starts from
        expect(
            given.map((address) => listen(state, { ADDRESS: address, PORT: '5000' })[1]),
        ).toStrictEqual([true, true, true, false, false, false, false]);
    });

    test('several listeners are aligned as a real Ubuntu aligns them, each address right and each port left', () => {
        // Given - three listeners of unequal widths, the ones `linux.guest.test.ts` starts for real
        const given = [
            ['127.0.0.1', '80'],
            ['::1', '80'],
            ['::', '65000'],
        ] as const;
        const { state } = ubuntu(packageData()).boot({});
        const held = given.reduce(
            (one, [ADDRESS, PORT]) => listen(one, { ADDRESS, PORT })[0],
            state,
        );

        // When - the model is asked
        const [answer] = program.scenarios[0]!.respond(held, {}, '');

        // Then - the lines are the real ones, in an order of its own
        expect(answer.stdout.trimEnd().split('\n').toSorted()).toStrictEqual([
            'LISTEN 0      4096           *:65000       *:*',
            'LISTEN 0      4096       [::1]:80       [::]:*',
            'LISTEN 0      4096   127.0.0.1:80    0.0.0.0:*',
        ]);
    });
});
