import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { TRUSTS } from '../trusts.ts';

describe('trusts', () => {
    test("the repair of a copy the engine refuses is the engine's own", () => {
        // Given - the repair as the engine's contract says it
        const contract = readFileSync(
            new URL(
                '../../../../../../../../../packages/core/machine/hypervisor/contract/modes.ts',
                import.meta.url,
            ),
            'utf8',
        );
        const repair =
            /tart-untrusted',\s+repair: "(?<said>[^:"]+):/u.exec(contract)?.groups?.said ?? 'none';

        // Then - the row says it word for word, after what it stops
        expect(TRUSTS.untrusted?.does?.toLowerCase()).toBe(
            `machines cannot run. ${repair.replaceAll('`', '')}.`.toLowerCase(),
        );
    });
});
