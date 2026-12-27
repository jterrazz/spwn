import { component, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { MachineChecks } from '../../../../../../application/fleet/model.ts';
import { NB } from '../../../../../../application/fleet/said.ts';
import { fixtureFleet } from '../../../../../outbound/fixture/fleet.ts';
import { postGiven } from './drawn.tsx';

const failing = (id: string): MachineChecks => ({
    checks: [
        {
            area: 'Storage',
            at: 1,
            check: 'space',
            fix: { verb: 'free' },
            have: '1',
            id: 'disk',
            name: 'disk',
            state: 'fail',
            want: '2',
        },
    ],
    device: id,
    machine: id,
    machinefile: 'base',
});

describe('rooms', () => {
    test('a device that is away keeps its dot off, even with a check that fails', async () => {
        // Given - the last checks of the three devices, one failing on each
        const value = ['mac-mini', 'macbook-pro', 'mac-mini-old'].map(failing);
        const page = postGiven({
            health: (receive) => {
                receive({ at: 1, kept: false, kind: 'read', value });
                return () => undefined;
            },
        });
        let tones: unknown;
        await component.render(page, async (visitor) => {
            await visitor.see(heading('Command post'));
            tones = [...document.querySelectorAll<HTMLElement>('.capc .hd [data-tone]')].map(
                (one) => one.dataset.tone,
            );
        });

        // Then - the two that answer ask, and the one that is away does not
        expect(tones).toStrictEqual(['warn', 'warn', 'off']);
    });

    test('what is kept for macOS is a share of the bar once an engine serves it', async () => {
        // Given - the demo's devices, the memory of each now said to be kept in part for macOS
        const page = postGiven({
            devices: (receive) =>
                fixtureFleet({ timer: { after: () => () => undefined } }).devices((answer) => {
                    receive(
                        answer.kind === 'read'
                            ? { ...answer, value: answer.value.map((one) => ({ ...one, kept: 9 })) }
                            : answer,
                    );
                }),
        });
        const result = await component.render(page, async (visitor) => {
            await visitor.see(heading('Command post'));
        });

        // Then - its share is named in the bar
        expect(result.html.text).toContain(`title="kept for macOS · 9${NB}GB"`);
    });
});
