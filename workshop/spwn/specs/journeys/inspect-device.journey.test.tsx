import { renderJourney } from '@jterrazz/design/journeys';
import { component } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import journey from './inspect-device.journey';

describe('inspect-device.journey', () => {
    test('plays the inspection and captures the device state', async () => {
        // Given - a fresh world and the same declaration used in the Workshop
        // When - a person inspects the machine
        const { captures, rendered } = await renderJourney(component, journey);
        // Then - the expected reading was drawn and no exception escaped
        expect(captures.map(({ name }) => name)).toStrictEqual(['device']);
        expect(rendered.errors.text).toBe('');
    });
});
