import { settled } from '@spwn/test/double';
import { readFileSync } from 'node:fs';

import { released } from '../__setup__/machines.ts';
import { emitMarks, engineMarks, marksFile } from './__setup__/marks.ts';

afterEach(settled);

describe('marks', () => {
    afterEach(released);

    test('the marks the gate of the desktop is tried with are the ones this engine makes: `make generate` writes them', async () => {
        // Given - the file the tests of the desktop's process read
        const file = readFileSync(marksFile, 'utf8');

        // When - the engine makes a mark for each act that carries one
        const rows = await engineMarks();

        // Then - the file holds these very ones
        expect(file).toBe(emitMarks(rows));
    });
});
