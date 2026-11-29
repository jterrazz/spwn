import { describe, expect, test } from 'vitest';

import type { Navigation } from '../../gateway/engine.ts';
import {
    AROUND,
    back,
    beneath,
    dragged,
    entered,
    forward,
    kept,
    opened,
    over,
    restored,
    sought,
    START,
    switched,
    toggled,
} from '../state.ts';

describe('state', () => {
    test('the Guide is drawn over the last page left that is not one of its steps, or the first of the space', () => {
        // Given - the Guide opened from Agent then walked one step, and the Guide a launch opens on
        const walked = opened(
            opened(switched(START, 'agent'), AROUND.guide),
            `${AROUND.guide}/notifications`,
        );
        const launched = { ...START, page: AROUND.guide };

        // Then - a step is over a page as the Guide is, Agent stays beneath, and a launch has Machine beneath
        expect([over(walked.page), over(AROUND.guide), over(AROUND.settings)]).toStrictEqual([
            true,
            true,
            false,
        ]);
        expect(beneath(walked)).toBe('agent/overview');
        expect(beneath(launched)).toBe('machine/overview');
    });

    test('opens on Machine, its first page, the bar at its default width', () => {
        // Given - the desktop as it first opens

        // Then - it shows the first page of Machine, at 256
        expect(START).toMatchObject({
            collapsed: false,
            page: 'machine/overview',
            space: 'machine',
            width: 256,
        });
    });

    test('a space comes back on the page it was left on', () => {
        // Given - Machine left on its Library for Agent
        const left = switched(opened(START, 'machine/library'), 'agent');

        // When - Machine is switched back to
        const returned = switched(left, 'machine');

        // Then - Agent had opened on its first page, and Machine is on its Library again
        expect(left).toMatchObject({ page: 'agent/overview', space: 'agent' });
        expect(returned).toMatchObject({ page: 'machine/library', space: 'machine' });
    });

    test('a page of the foot belongs to no space, and the space shown stays', () => {
        // Given - the desktop on Agent
        const agent = switched(START, 'agent');

        // When - Devices is opened, then the same space is pressed
        const devices = opened(agent, AROUND.devices);
        const pressed = switched(devices, 'agent');

        // Then - Agent stayed the space shown, and pressing it leaves Devices for its page
        expect(devices).toMatchObject({ page: AROUND.devices, space: 'agent' });
        expect(pressed).toMatchObject({ page: 'agent/overview', space: 'agent' });
    });

    test('back and forward go through the pages opened, and a page opened forgets what was ahead', () => {
        // Given - three pages opened in a row
        const third = opened(opened(START, 'machine/library'), 'os/overview');

        // When - the desktop goes back twice, forward once, then opens another page
        const start = back(back(third));
        const second = forward(start);
        const other = opened(second, 'agent/overview');

        // Then - each step lands on its page with its space, and nothing is ahead of the new one
        expect(start).toMatchObject({ page: 'machine/overview', space: 'machine' });
        expect(second).toMatchObject({ page: 'machine/library', space: 'machine' });
        expect(forward(other)).toBe(other);
        expect(back(START)).toBe(START);
    });

    test('the bar snaps to 4 between 248 and 360, and collapses under 200', () => {
        // Given - the edge of the bar dragged to six places
        const widths = [199, 200, 247, 301, 303, 500].map((at) => dragged(START, at));

        // Then - under 200 it collapses and keeps its width; above, it snaps within its bounds
        expect(widths.map((state) => [state.collapsed, state.width])).toStrictEqual([
            [true, 256],
            [false, 248],
            [false, 248],
            [false, 300],
            [false, 304],
            [false, 360],
        ]);
    });

    test('a bar dragged under 200 from where it began keeps the width it had', () => {
        // Given - a bar 320 wide
        const wide = dragged(START, 320);

        // When - one drag takes it through its minimum and under the collapse line, each step measured from where it began
        const steps = [280, 248, 210, 150].map((at) => dragged(wide, at));

        // Then - it narrows, stops at 248, then collapses with its 320 kept
        expect(steps.map((state) => [state.collapsed, state.width])).toStrictEqual([
            [false, 280],
            [false, 248],
            [false, 248],
            [true, 320],
        ]);
    });

    test('a collapsed bar expands back to the width it had', () => {
        // Given - a bar dragged to 320, then collapsed
        const collapsed = toggled(dragged(START, 320));

        // When - it is expanded
        const expanded = toggled(collapsed);

        // Then - it is 320 wide again
        expect(collapsed.collapsed).toBe(true);
        expect(expanded).toMatchObject({ collapsed: false, width: 320 });
    });

    test('what is kept is restored: the bar, the space, the page and the last page of each space', () => {
        // Given - a desktop moved around, its bar resized and collapsed
        const elsewhere = switched(opened(START, 'machine/library'), 'os');
        const moved = toggled(dragged(elsewhere, 288));

        // When - it is kept as text and restored
        const again = restored(kept(moved));

        // Then - it is where it was, with no page behind it
        expect(again).toStrictEqual({ ...moved, ahead: [], past: [] });
    });

    test('what cannot be read is restored as the first opening, part by part', () => {
        // Given - nothing kept, text that is no JSON, and parts of the wrong shape
        const broken = JSON.stringify({ last: { agent: 'os/overview' }, space: 'moon', width: 12 });

        // Then - each opens as at first: a width under the collapse line is not a width, a last page of another space is dropped
        expect(restored(undefined)).toStrictEqual(START);
        expect(restored('{')).toStrictEqual(START);
        expect(restored(broken)).toStrictEqual(START);
    });

    test('a page is found by the entry that opens it, in a navigation or in the foot', () => {
        // Given - a navigation with one entry in Agent
        const navigation: Navigation = {
            agent: [
                {
                    entries: [{ label: 'Teams', mark: 'team', nested: false, page: 'agent/teams' }],
                    title: 'Workforce',
                    unread: undefined,
                },
            ],
            machine: [],
            os: [],
        };

        // Then - the entry's label, the foot's names, and none for a page no entry opens
        expect(entered(navigation, 'agent/teams')?.label).toBe('Teams');
        expect(entered(navigation, AROUND.devices)?.label).toBe('Devices');
        expect(entered(navigation, AROUND.settings)?.label).toBe('Permissions');
        expect(entered(navigation, 'os/nowhere')).toBeUndefined();
    });

    test('what is sought lists the pages named like what is typed, each once, the trees before the foot', () => {
        // Given - Teams listed twice in Agent, and a page of OS
        const teams = { label: 'Teams', mark: 'team', nested: false, page: 'agent/teams' };
        const navigation: Navigation = {
            agent: [{ entries: [teams, teams], title: 'Workforce', unread: undefined }],
            machine: [],
            os: [
                {
                    entries: [
                        { label: 'Devices list', mark: 'grid', nested: false, page: 'os/listed' },
                    ],
                    title: undefined,
                    unread: undefined,
                },
            ],
        };

        // Then - whatever the case, Teams once under its space, a tree's page before the foot's, nothing for no name
        expect(sought(navigation, 'TEAM')).toStrictEqual([{ entry: teams, space: 'agent' }]);
        expect(sought(navigation, 'devices').map(({ entry }) => entry.page)).toStrictEqual([
            'os/listed',
            AROUND.devices,
        ]);
        expect(sought(navigation, 'nothing like it')).toStrictEqual([]);
    });
});
