import { describe, expect, test } from 'vitest';

import { selected } from '../../__setup__/built.ts';

describe('selection', () => {
    test.each([false, true])('host selection applies with every = %s', (every) => {
        // Given - the same checkout on a Linux bench and in a Mac guest
        const linux = selected(every, 'linux');
        const mac = selected(every, 'darwin');
        const folder = '../../app/cli/specs/stories/overview/';

        // Then - closed reads run on both and only Linux runs the guest disk check
        expect(linux).toContain(`${folder}linux-disk-warning.spec.yaml`);
        expect(mac).toContain(`${folder}closed-reads.spec.yaml`);
        expect(mac).toStrictEqual(linux.filter((path) => !path.includes('/linux-')));
    });
});
