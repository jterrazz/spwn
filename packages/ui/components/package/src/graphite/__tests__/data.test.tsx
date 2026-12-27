import { component } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import { Chart, HealthCount, Meter, Ring, ShareBar } from '../data.tsx';

async function drawn(ui: ReactElement): Promise<string> {
    const result = await component.render(ui);
    return result.html.text;
}

describe('data', () => {
    test('a meter and a health count draw their share as a width, amber past the threshold', async () => {
        // Given - a high meter and a failing count
        const meter = await drawn(<Meter high max={100} text="84 %" value={84} />);
        const count = await drawn(
            <HealthCount failing pass={8} title="8 of 9 checks pass" total={9} />,
        );

        // Then - the fill is a share of the track
        expect([meter, count]).toStrictEqual([
            '<span class="meter"><i><b class="hi" style="width: 84%;"></b></i><span>84 %</span></span>',
            '<span class="hfrac" title="8 of 9 checks pass"><span class="mono">8/9</span><i><b class="hi" style="width: 88.8889%;"></b></i></span>',
        ]);
    });

    test('a share bar names each machine, ghosts the one leaving, flexes the free well and hatches the kept', async () => {
        // Given - a device bar with two machines, the second leaving
        const bar = await drawn(
            <ShareBar
                kept={{ name: 'kept for macOS · 8 GB', share: 0.125 }}
                leaving="b"
                parts={[
                    { name: 'a', share: 0.25, slot: 'k1' },
                    { name: 'b', share: 0.5, slot: 'k2' },
                ]}
                size="xl"
            />,
        );

        // Then - the slots are the data colours, then the well, then the kept share
        expect(bar).toBe(
            '<div class="share xl"><i title="a" style="background-color: var(--k1); width: 25%;"></i><i class="leave" title="b" style="background-color: var(--k2); width: 50%;"></i><i style="background: none; flex: 1 1 0%;"></i><i class="rs" title="kept for macOS · 8 GB" style="width: 12.5%;"></i></div>',
        );
    });

    test('a chart draws a gap where nothing was measured, a high bar in amber, and its three ends', async () => {
        // Given - a span of four, the second never measured, the third past the threshold
        const result = await component.render(
            <Chart
                axis={['1 h ago', 'max 100 %', 'now']}
                label="CPU over 1 h"
                max={100}
                say={(value) => `${value} %`}
                threshold={80}
                values={[10, null, 90, 40]}
            />,
        );

        // Then - the gap has no height, the high bar is amber, the axis says its ends
        expect(result.html.text).toBe(
            '<div class="chart"><div aria-label="CPU over 1 h" class="bars" role="img"><i style="height: 10%;"></i><i class="gap"></i><i class="hi" style="height: 90%;"></i><i style="height: 40%;"></i></div><div class="axis"><span>1 h ago</span><span>max 100 %</span><span>now</span></div></div>',
        );
    });

    test('a bar that stands above the line is tinted from the line up, unless its threshold tints it whole', async () => {
        // Given - a peak over the line, the same in a lasting run, and one under it
        const html = await drawn(
            <Chart
                axis={['1 h', '', 'now']}
                label="Load"
                line={100}
                max={300}
                say={String}
                threshold={[1]}
                values={[200, 200, 50]}
            />,
        );

        // Then - the first carries where the line crosses it, the second is whole, the third plain
        expect(html).toContain('class="peak" style="height: 66.6667%; --line: 50.00%;"');
        expect(html.match(/<i class="hi" style="height: 66\.6667%;"/gu)).toHaveLength(1);
        expect(html).toContain('<i style="height: 16.6667%;"');
    });

    test('a ring fills its share of 24 px, amber once a check fails', async () => {
        // Given - eight of nine passing, one failing
        const html = await drawn(<Ring failing pass={8} total={9} />);

        // Then - the stroke is the share of the circle, in amber
        expect(html).toBe(
            '<svg aria-hidden="true" class="ring" height="24" viewBox="0 0 24 24" width="24"><circle cx="12" cy="12" fill="none" r="9" stroke="var(--s3)" stroke-width="2.5"></circle><circle cx="12" cy="12" fill="none" r="9" stroke="var(--warn)" stroke-dasharray="50.27 56.55" stroke-linecap="round" stroke-width="2.5" transform="rotate(-90 12 12)"></circle></svg>',
        );
    });
});
