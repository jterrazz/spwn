import { component, heading } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Variant } from '../../../../../outbound/fixture/world.ts';
import { Overlaying } from '../../../overlays/__tests__/given.tsx';
import { Composed } from '../../../shell/composed.tsx';
import { fixture, NOW } from '../../journal/__tests__/hosted.tsx';
import { LoadCell, PhoneCell } from '../cells.tsx';
import { gauge } from '../load.ts';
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

// value: a machine whose memory is of now, and whose disk was last read a minute ago.
const load = { cpu: undefined, disk: gauge(5, 10, 1, NOW - 60_000), memory: gauge(4, 8, 1) };

function Page(): ReactElement {
    return (
        <>
            <h1>Gauges</h1>
            <LoadCell alone={false} load={load} />
            <table>
                <tbody>
                    <tr>
                        <PhoneCell load={load} shown />
                    </tr>
                </tbody>
            </table>
        </>
    );
}

describe('cells', () => {
    test('a figure that is no longer of now is marked old beside its date, on a phone too', async () => {
        // Given - one figure of now and one read before, in both shapes of the table
        globalThis.history.replaceState(null, '', '#/machines');
        const marks: (readonly [string, boolean])[] = [];
        await component.render(
            <Overlaying seen={[]}>
                <Composed
                    clock={() => NOW}
                    find={() => undefined}
                    fleet={fixture('drawn')}
                    pages={[{ Page, routes: ['machines'] }]}
                    tabs={[]}
                />
            </Overlaying>,
            async (visitor) => {
                await visitor.see(heading('Gauges'));
                for (const one of document.querySelectorAll('.bm, .pmt:not(.off)')) {
                    marks.push([one.getAttribute('title') ?? '', one.classList.contains('old')]);
                }
            },
        );

        // Then - the mark and the date go together
        expect(marks).toHaveLength(4);
        expect(marks.map(([title]) => title.includes('last read'))).toStrictEqual(
            marks.map(([, old]) => old),
        );
        expect(marks.filter(([, old]) => old)).toHaveLength(2);
    });

    test('a Mac that is away says once since when, and once that nothing is measured on it', async () => {
        // Given - the Machines page, with a machine on a Mac that is away
        const said: string[] = [];
        const marks: string[] = [];
        const result = await component.render(machines('drawn'), async (visitor) => {
            await visitor.see(heading('Machines'));
            said.push(...textsOf('.grps .blk:last-child td.stc'));
            marks.push(...textsOf('.grps .blk:last-child td:is(.ldc, .pm)'));
        });

        // Then - the date on the Mac's row alone, and one mark per row, except the first phone row which names every gauge
        expect(said).toStrictEqual(['Away since Dec 10', 'Away']);
        expect(marks).toStrictEqual(['—', 'Load —Mem —Disk —', '—', '—']);
        expect(result.html.text.match(/title="Load, memory and disk: unknown"/gu)).toHaveLength(3);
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
