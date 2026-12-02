import { createHash } from 'node:crypto';

import { attestation } from '../__setup__/attested.ts';
import { dirTree } from '../__setup__/case.ts';
import { settled } from '../__setup__/settle.ts';
import { kitFolder } from '../__setup__/systems.ts';

const kit = dirTree(kitFolder);

describe('attested', () => {
    afterEach(settled);

    test('every attested row names a case that is there, by the hash of its bytes, and none is lost', () => {
        // Given - every row of every attested file, and the bytes of the case each names
        const { rows } = attestation(kit);
        const stale = rows.filter((row) => {
            const bytes = kit.read(row.case);
            return (
                bytes === undefined ||
                row.hash !== `sha256:${createHash('sha256').update(bytes).digest('hex')}`
            );
        });

        // Then - each row's case is there with the bytes it attested, and the rows are 38 or more
        expect([stale.map((row) => `${row.system}: ${row.case}`), rows.length >= 38]).toStrictEqual([
            [],
            true,
        ]);
    });
});
