import { realKernel } from '@spwn/core/engine/system';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { AT_TERMINAL } from '../../../app/desktop/src/application/fleet/said.ts';
import { ACTIONS } from '../../../app/desktop/src/infrastructure/inbound/window/parts/recorded.tsx';
import { declared } from '../../../app/engine/declared.ts';
import { lined } from '../../../app/engine/lined.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));

describe('recorded', () => {
    test('every call the journal keeps has its words in the window', () => {
        // Given - each call the program declares that leaves a line
        const kernel = realKernel(() => {
            throw new Error('a declaration of the program ends nothing');
        });
        const kept = declared(kernel)
            .map((handler) => handler.meta())
            .filter((meta) => lined(meta))
            .map(({ name }) => name);

        // Then - there are many, and none is an action without a name
        expect(kept.length).toBeGreaterThan(30);
        expect(kept.filter((name) => ACTIONS[name] === undefined)).toStrictEqual([]);
    });

    test('the sign-ins the window sends to a terminal are those that ask there', () => {
        // Given - each service of the store
        const folder = join(root, 'extensions/accounts/store/sign-in');
        const asking = readdirSync(folder)
            .filter((file) => /^terminal: true$/mu.test(readFileSync(join(folder, file), 'utf8')))
            .map((file) => file.replace('.yaml', ''));

        // Then - the same ones
        expect(asking).toStrictEqual([...AT_TERMINAL]);
    });
});
