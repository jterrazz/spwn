import { button, component, focused, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { flat, hosted } from '../../journal/__tests__/hosted.tsx';
import { module } from '../page.tsx';

describe('page', () => {
    test('lists each device with its state, hardware, machines, free memory and engine version', async () => {
        // Given - the Devices page of the demo
        const result = await component.render(hosted(module, '#/devices'), async (visitor) => {
            await visitor.see(focused(heading('Devices')));
        });

        // Then - three computers, the local one says Local, the far one Remote, the lost one Unreachable
        const text = flat(result.content.text);
        expect(text).toContain('3 computers of yours run Spwn');
        expect(text).toContain('Mac mini Local M4 Pro · 14 cores · 64 GB');
        expect(text).toContain('Mac mini (old) Unreachable M2 · 8 cores · 16 GB');
        expect(text.match(/1\.0\.0-beta\.\d(?<late> · updates when it is back)?/gu)).toStrictEqual([
            '1.0.0-beta.5',
            '1.0.0-beta.5',
            '1.0.0-beta.3 · updates when it is back',
        ]);
    });

    test('a device that does not answer has no free memory: a dash, never a zero', async () => {
        // Given - the demo's fleet
        const result = await component.render(hosted(module, '#/devices'), async (visitor) => {
            await visitor.see(heading('Devices'));
        });

        // Then - the old Mac mini's row ends in a dash on its memory
        expect(result.html.text).toContain('<span class="none">—</span>');
    });

    test('a row opens its device, which is a machine of the window', async () => {
        // Given - the Devices page
        await component.render(hosted(module, '#/devices'), async (visitor) => {
            await visitor.see(heading('Devices'));
            await visitor.click(button('Mac mini'));
        });

        // Then - the window moved to the device's Overview
        expect(globalThis.location.hash).toBe('#/machine/mac-mini/overview');
    });

    test('add a device opens the name sheet before anything runs', async () => {
        // Given - the Devices page in a shell whose ask only says
        const result = await component.render(hosted(module, '#/devices'), async (visitor) => {
            await visitor.click(button('Add a device…'));
            await visitor.see(button('Continue →'));
        });

        // Then - nothing ran: the act was announced and answered as cancelled
        expect(result.content.text).toContain('device-target');
        expect(result.errors.text).toBe('');
    });

    test('on the engine source the fields no call serves are dashes, and the machines of a device too', async () => {
        // Given - the unserved fleet
        const result = await component.render(
            hosted(module, '#/devices', { variant: 'unserved' }),
            async (visitor) => {
                await visitor.see(heading('Devices'));
            },
        );

        // Then - no model of the demo is drawn
        expect(result.content.text).not.toContain('M4 Pro');
        expect(result.content.text.match(/Paired device/gu) ?? []).toHaveLength(2);
        expect(result.html.text).toContain('class="none"');
    });
});
