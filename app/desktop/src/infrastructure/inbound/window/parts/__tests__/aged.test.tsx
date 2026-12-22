import { component, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Follow } from '../../../../../application/fleet/read.ts';
import { Overlaying } from '../../overlays/__tests__/given.tsx';
import { module as extensions } from '../../pages/extensions/page.tsx';
import { fixture, hosted, NOW } from '../../pages/journal/__tests__/hosted.tsx';
import { module as machine } from '../../pages/machine/page.tsx';
import { module as machines } from '../../pages/machines/page.tsx';
import { module as overview } from '../../pages/overview/page.tsx';
import type { PageModule } from '../../shell/modules.ts';
import { agedOf } from '../aged.ts';

const HOUR = 3_600_000;

// value: an answer heard one hour before the clock and never read again since, as a page left open holds it.
function hourOld<T>(follow: Follow<T>): Follow<T> {
    return (heard) =>
        follow((read) => {
            heard(read.kind === 'read' ? { ...read, at: read.at - HOUR } : read);
        });
}

function aged(fleet: Fleet): Fleet {
    return {
        ...fleet,
        accounts: (place) => hourOld(fleet.accounts(place)),
        awake: (place) => hourOld(fleet.awake(place)),
        health: hourOld(fleet.health),
        needs: hourOld(fleet.needs),
        network: (place) => hourOld(fleet.network(place)),
        rules: hourOld(fleet.rules),
    };
}

async function dates(page: PageModule, address: string, title: string, fleet: Fleet) {
    const result = await component.render(
        <Overlaying seen={[]}>{hosted(page, address, { fleet })}</Overlaying>,
        async (visitor) => {
            await visitor.see(heading(title));
        },
    );
    return [...result.content.text.matchAll(/as of \d\d:\d\d/gu)].length;
}

describe('aged', () => {
    test('an answer is dated from two minutes on, or as soon as it is kept', () => {
        // Given - one read, heard at the clock
        const read = { at: NOW, kept: false, kind: 'read', value: 1 } as const;

        // Then - silent while fresh, dated after, dated at once when kept from a broken read
        expect(agedOf(read, NOW + 119_999)).toBeUndefined();
        expect(agedOf(read, NOW + 120_000)).toMatch(/^as of \d\d:\d\d$/u);
        expect(agedOf({ ...read, kept: true }, NOW + 60_000)).toMatch(/^as of/u);
        expect(agedOf({ kind: 'waiting' }, NOW)).toBeUndefined();
    });

    test('the machine Overview dates the accounts, ports and awake answers it still shows', async () => {
        // Given - three answers read an hour ago, and the same page on fresh ones
        const fleet = fixture('real');
        const address = '#/machine/This%20Mac/overview';

        // Then - one date for each of the three, none on a fresh page
        await expect(dates(machine, address, 'Mac Mini', aged(fleet))).resolves.toBe(3);
        await expect(dates(machine, address, 'Mac Mini', fleet)).resolves.toBe(0);
    });

    test('an extension dates its live answer without closing what is open', async () => {
        // Given - ports read an hour ago
        const fleet = fixture('real');

        // Then - the page says so once
        await expect(
            dates(extensions, '#/extensions/ports', 'Extensions', aged(fleet)),
        ).resolves.toBe(1);
        await expect(dates(extensions, '#/extensions/ports', 'Extensions', fleet)).resolves.toBe(0);
    });

    test('how long this Mac has been up grows from the instant it was read', async () => {
        // Given - the Mac of the demo documents, read an hour ago, and one read now
        const fleet = fixture('real');
        const address = '#/machine/This%20Mac/overview';
        const hours = async (one: Fleet) => {
            const result = await component.render(
                <Overlaying seen={[]}>{hosted(machine, address, { fleet: one })}</Overlaying>,
                async (visitor) => {
                    await visitor.see(heading('Mac Mini'));
                },
            );
            return Number(/up (?<hours>\d+)\sh/u.exec(result.content.text)?.groups?.hours);
        };

        // Then - one hour more on the older read
        const read = await hours(fleet);
        await expect(hours({ ...fleet, device: hourOld(fleet.device) })).resolves.toBe(read + 1);
    });

    test('the Machines page dates the results of its Checks column', async () => {
        // Given - the demo fleet, its checks an hour old
        const fleet = fixture('drawn');

        // Then - one date under the table, none on a fresh page
        await expect(dates(machines, '#/machines', 'Machines', aged(fleet))).resolves.toBe(1);
        await expect(dates(machines, '#/machines', 'Machines', fleet)).resolves.toBe(0);
    });

    test('the Command post dates old needs, checks and rules', async () => {
        // Given - the demo fleet, its three answers an hour old
        const fleet = fixture('drawn');

        // Then - the needs, the checks and the rules each say when they were read
        await expect(dates(overview, '#/overview', 'Command post', aged(fleet))).resolves.toBe(3);
        await expect(dates(overview, '#/overview', 'Command post', fleet)).resolves.toBe(0);
    });
});
