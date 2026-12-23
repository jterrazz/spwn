import { component, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { Overlaying } from '../../../overlays/__tests__/given.tsx';
import { Composed } from '../../../shell/composed.tsx';
import { fixture, NOW } from '../../journal/__tests__/hosted.tsx';
import { module } from '../page.tsx';

describe('cells', () => {
    test('a Mac that is away says once since when, and once that nothing is measured on it', async () => {
        // Given - the Machines page, with a machine on a Mac that is away
        globalThis.history.replaceState(null, '', '#/machines');
        const said: string[] = [];
        const marks: string[] = [];
        const result = await component.render(
            <Overlaying seen={[]}>
                <Composed
                    clock={() => NOW}
                    find={() => undefined}
                    fleet={fixture('drawn')}
                    pages={[module]}
                    tabs={[]}
                />
            </Overlaying>,
            async (visitor) => {
                await visitor.see(heading('Machines'));
                const states = document.querySelectorAll('.grps .blk:last-child td.stc');
                said.push(...[...states].map((state) => state.textContent));
                const figures = document.querySelectorAll('.grps .blk:last-child td:is(.ldc, .pm)');
                marks.push(...[...figures].map((figure) => figure.textContent));
            },
        );

        // Then - the date on the Mac's row alone, and one mark on each row for its three unknown figures, on a phone too
        expect(said).toStrictEqual(['Away since Dec 10', 'Away']);
        expect(marks).toStrictEqual(['—', '—', '—', '—']);
        expect(result.html.text.match(/title="Load, memory and disk: unknown"/gu)).toHaveLength(4);
    });
});
