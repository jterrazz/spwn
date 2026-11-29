import type { Request } from '@jterrazz/station-api';
import {
    button,
    clock,
    component,
    content,
    file,
    heading,
    region,
    waitUntil,
    within,
} from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { pageOver } from '../../../../../composition/__tests__/page-over';
import { spanOf } from '../../../../../domain/activity/measures';
import { keyTyped } from '../../../../../domain/machines/machines';
import { unansweredAt } from '../../../../../infrastructure/outbound/engine-replay/__tests__/unanswered';
import { recordingsOf } from '../../../../../infrastructure/outbound/engine-replay/recordings';
import type { Pace, Recording } from '../../../../../infrastructure/outbound/engine-replay/replay';
import { routeTo } from '../../../../navigation/__tests__/routes';
import type { Route } from '../../../../navigation/route';

const recordingFor = await recordingsOf('disk-low', 'mini-offline', 'one-mac', 'two-macs');

const macLog = region('What Machines did on this Mac');

const LOG_READ_AT = 'read at 14:20';

// value: long enough that the day never answers while the spec looks.
const A_MINUTE = 60_000;

function graphOf(request: Request): unknown {
    const input: unknown = 'in' in request ? request.in : undefined;
    return typeof input === 'object' && input !== null && 'graph' in input
        ? input.graph
        : undefined;
}

function heldOpacity(): null | string {
    const held = [...document.querySelectorAll('main [aria-busy="true"]')].find(
        (busy) => getComputedStyle(busy).display !== 'contents',
    );
    return held ? getComputedStyle(held).opacity : null;
}

function activityOf(world: string, machine: string) {
    return pageOver(recordingFor(world), {
        machine: keyTyped(machine),
        page: 'machine',
        tab: 'Activity',
    });
}

describe('Activity', () => {
    test("a calm Mac's Activity is its measures, its busiest and its facts", async () => {
        // Given - This Mac over two-macs, which raises no finding, its log read at 14:20
        using _ = clock.at('2026-11-04T14:20:00Z');
        const result = await component.render(
            activityOf('two-macs', 'macbook-pro'),
            async (visitor) => {
                // When - its activity and its log have been read
                await visitor.see(heading('Nothing to look at.'));
                await visitor.see(within(macLog, content(LOG_READ_AT, { exact: false })));
            },
        );

        // Then - the four measures, the busiest by CPU and the Mac's facts are the engine's
        await expect(result.tree).toMatch(file('./__expected__/two-macs-this-mac.aria.yaml'));
    });

    test("a finding heads the tab in the engine's words, with its fix", async () => {
        // Given - This Mac over disk-low, whose disk is almost full, its log read at 14:20
        using _ = clock.at('2026-11-04T14:20:00Z');
        const result = await component.render(
            activityOf('disk-low', 'macbook-pro'),
            async (visitor) => {
                // When - its activity and its log have been read
                await visitor.see(heading('Disk almost full: 4 % free.'));
                await visitor.see(within(macLog, content(LOG_READ_AT, { exact: false })));
            },
        );

        // Then - the finding is the verdict, its severity a word and its command beside it
        await expect(result.tree).toMatch(file('./__expected__/disk-low-this-mac.aria.yaml'));
    });

    test('a Mac whose kernel counted nothing shows unknown, never zeros', async () => {
        // Given - This Mac over one-mac, whose meter counted no tick and no memory, its log read at 14:20
        using _ = clock.at('2026-11-04T14:20:00Z');
        const result = await component.render(
            activityOf('one-mac', 'macbook-pro'),
            async (visitor) => {
                // When - its activity and its log have been read
                await visitor.see(heading('Nothing to look at.'));
                await visitor.see(within(macLog, content(LOG_READ_AT, { exact: false })));
            },
        );

        // Then - each measure is a question mark, not a zero
        await expect(result.tree).toMatch(file('./__expected__/one-mac-this-mac.aria.yaml'));
    });

    test('a VM its Mac keeps no history of is read inside it, and its refusal shown', async () => {
        // Given - api over two-macs, a VM that is stopped, its log read at 14:20
        using _ = clock.at('2026-11-04T14:20:00Z');
        const result = await component.render(activityOf('two-macs', 'api'), async (visitor) => {
            // When - its Mac answered no history, then the VM itself was asked
            await visitor.see(heading('api is stopped.'));
            await visitor.see(
                within(
                    region('What api prints'),
                    content('0 lines · read at 14:20', { exact: false }),
                ),
            );
        });

        // Then - the tab is the VM's own refusal, no measure is drawn, and its log is still read
        await expect(result.tree).toMatch(file('./__expected__/two-macs-api.aria.yaml'));
    });

    test('a Mac that does not answer is no answer, never a zero', async () => {
        // Given - the Mac mini over mini-offline, no read asked at it ever answered
        const unanswered = unansweredAt(recordingFor('mini-offline'), 'mac-mini');
        const result = await component.render(
            pageOver(unanswered, {
                machine: keyTyped('mac-mini'),
                page: 'machine',
                tab: 'Activity',
            }),
            async (visitor) => {
                // When - its activity is asked
                await visitor.see(heading('No answer from the engine.'));
            },
        );

        // Then - the tab draws no measure
        await expect(result.tree).toMatch(file('./__expected__/mini-offline-mini.aria.yaml'));
    });

    test("an Unseen Mac's refusal is the whole tab: the engine's sentence, no tile", async () => {
        // Given - the Mac mini over mini-offline, whose activity.read the engine refuses as remote.unreachable
        const world = recordingFor('mini-offline');
        const refused: Recording = {
            ...world,
            exchanges: [
                ...world.exchanges,
                {
                    answers: [
                        {
                            error: {
                                code: 'remote.unreachable',
                                message: 'mac-mini does not answer',
                                subject: 'mac-mini',
                                type: 'unreachable',
                            },
                            v: 2,
                        },
                    ],
                    request: {
                        in: { graph: 360_000_000_000 },
                        target: { name: 'mac-mini' },
                        watch: 'activity.read',
                    },
                },
            ],
        };
        const result = await component.render(
            pageOver(refused, routeTo('mac-mini', 'Activity')),
            async (visitor) => {
                // When - its activity is asked
                await visitor.see(heading('mac-mini does not answer.'));
            },
        );

        // Then - no measure, no placeholder of one
        expect(result.tree.text).not.toContain('CPU');
        expect(result.tree.text).not.toContain('Memory');
    });

    test('the switches choose the window and the order of the busiest', async () => {
        // Given - This Mac over two-macs, read over the hour, its log read at 14:20
        using _ = clock.at('2026-11-04T14:20:00Z');
        const result = await component.render(
            activityOf('two-macs', 'macbook-pro'),
            async (visitor) => {
                await visitor.see(heading('Nothing to look at.'));
                await visitor.see(within(macLog, content(LOG_READ_AT, { exact: false })));

                // When - the day is chosen, then the busiest by memory
                await visitor.click(button('24 h'));
                await visitor.see(heading('Nothing to look at.'));
                await visitor.click(button('By memory'));

                // Then - the VM's process leads by its resident memory
                await visitor.see(content('4.1 GB'));
            },
        );
        await expect(result.tree).toMatch(file('./__expected__/two-macs-day-memory.aria.yaml'));
    });

    test('a span switched keeps the last span drawn, dimmed and busy, until the new one answers', async () => {
        // Given - This Mac over two-macs, its day of activity answering only a minute after it is asked
        const pace: Pace = {
            gestureFrame: 0,
            latency: (request) => (graphOf(request) === spanOf('24h').ns ? A_MINUTE : 0),
        };
        const route: Route = routeTo('macbook-pro', 'Activity');
        let held: null | string = null;
        const result = await component.render(
            pageOver(recordingFor('two-macs'), route, undefined, pace),
            async (visitor) => {
                await visitor.see(heading('Nothing to look at.'));

                // When - the day is chosen
                await visitor.click(button('24 h'));
                await waitUntil(() => heldOpacity() === '0.55', { why: 'the hour held, dimmed' });
                held = heldOpacity();

                // Then - the hour's verdict is still drawn
                await visitor.see(heading('Nothing to look at.'));
            },
        );

        // Then - it is dimmed and busy while the day is read, and nothing failed
        expect(held).toBe('0.55');
        expect(result.errors.text).toBe('');
    });

    test("a VM among a Mac's busiest opens that VM's Activity", async () => {
        // Given - This Mac over two-macs, linux-1 among its busiest
        const result = await component.render(
            activityOf('two-macs', 'macbook-pro'),
            async (visitor) => {
                await visitor.see(content('a machine of this Mac'));

                // When - its row is opened
                await visitor.click(content('a machine of this Mac'));

                // Then - linux-1's own Activity is shown
                await visitor.see(heading('linux-1 running'));
            },
        );
        expect(result.errors.text).toBe('');
    });
});
