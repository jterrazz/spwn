import { ubuntu } from '../../../double/src/kit.ts';
import { listen } from '../../../double/src/program.ts';
import { settled } from '../../../double/src/settle.ts';
import { packageData } from '../../__setup__/data.ts';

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
});
