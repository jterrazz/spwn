import { settled } from '@spwn/test/double';

import { isMark } from '../../../kernel/confirmation/mark.ts';
import { released } from '../__setup__/machines.ts';
import { engineMarks } from './__setup__/marks.ts';

afterEach(settled);

describe('shape', () => {
    afterEach(released);

    test('each act that carries a mark carries one of the same shape, a doubt said before it', async () => {
        // Given - every act the window hands back with a mark
        const rows = await engineMarks();

        // When - the mark the engine made for each is read
        const odd = rows.filter(([, mark]) => !isMark(mark.replace(/^doubt:/u, '')));

        // Then - none is of another shape
        expect(rows.length).toBeGreaterThan(0);
        expect(odd).toStrictEqual([]);
    });
});
