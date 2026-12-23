import { component, heading } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Variant } from '../../../../../outbound/fixture/world.ts';
import { Overlaying } from '../../../overlays/__tests__/given.tsx';
import { Composed } from '../../../shell/composed.tsx';
import { fixture, NOW } from '../../journal/__tests__/hosted.tsx';
import { module } from '../page.tsx';

function machines(variant: Variant): ReactElement {
    globalThis.history.replaceState(null, '', '#/machines');
    return (
        <Overlaying seen={[]}>
            <Composed
                clock={() => NOW}
                find={() => undefined}
                fleet={fixture(variant)}
                pages={[module]}
                tabs={[]}
            />
        </Overlaying>
    );
}

const textsOf = (selector: string): readonly string[] =>
    [...document.querySelectorAll(selector)].map((one) => one.textContent);

const phoneMarks = (row: number): string =>
    `.grps .blk:first-child tr:nth-child(${String(row)}) .pmt`;

describe('cells', () => {
    test('a Mac that is away says once since when, and once that nothing is measured on it', async () => {
        // Given - the Machines page, with a machine on a Mac that is away
        const said: string[] = [];
        const marks: string[] = [];
        const result = await component.render(machines('drawn'), async (visitor) => {
            await visitor.see(heading('Machines'));
            said.push(...textsOf('.grps .blk:last-child td.stc'));
            marks.push(...textsOf('.grps .blk:last-child td:is(.ldc, .pm)'));
        });

        // Then - the date on the Mac's row alone, and one mark on each row for its three unknown figures, on a phone too
        expect(said).toStrictEqual(['Away since Dec 10', 'Away']);
        expect(marks).toStrictEqual(['—', '—', '—', '—']);
        expect(result.html.text.match(/title="Load, memory and disk: unknown"/gu)).toHaveLength(4);
    });

    test('on a phone the first row names its three figures even with nothing measured', async () => {
        // Given - the Machines page on a source that serves no figure
        const rows: (readonly string[])[] = [];
        await component.render(machines('unserved'), async (visitor) => {
            await visitor.see(heading('Machines'));
            rows.push(textsOf(phoneMarks(1)), textsOf(phoneMarks(2)));
        });

        // Then - the names that head the rows under it stay, and the next row has its one mark
        expect(rows).toStrictEqual([['Load —', 'Mem —', 'Disk —'], ['—']]);
    });
});
