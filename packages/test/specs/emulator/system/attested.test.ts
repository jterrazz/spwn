import { createHash } from 'node:crypto';

import { packageData } from '../../../case/own.ts';
import { attestation } from '../../../double/src/attested.ts';
import { mapTree } from '../../../double/src/case.ts';
import { settled } from '../../../double/src/settle.ts';

const system = mapTree(packageData().files);

describe('attested', () => {
    afterEach(settled);

    test('every attested row names a case that is there, by the hash of its bytes, and none is lost', () => {
        // Given - every row of every attested file, and the bytes of the case each names
        const { rows } = attestation(system);
        const stale = rows.filter((row) => {
            const bytes = system.read(row.case);
            return (
                bytes === undefined ||
                row.hash !== `sha256:${createHash('sha256').update(bytes).digest('hex')}`
            );
        });

        // Then - each row's case is there with the bytes it attested, and the rows are 38 or more
        expect([stale.map((row) => `${row.system}: ${row.case}`), rows.length >= 38]).toStrictEqual(
            [[], true],
        );
    });
});
