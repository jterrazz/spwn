import { component, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { UNSERVED } from '../../../../../../application/fleet/read.ts';
import { module } from '../../../pages/extensions/page.tsx';
import { hosted } from '../../../pages/journal/__tests__/hosted.tsx';
import { fixture } from './demo.ts';

describe('bodies', () => {
    test('the current figure and its chart leave a silent read to the one notice of the shell', async () => {
        // Given - an Activity request slow enough to offer its retry
        const fleet = fixture('real');
        const result = await component.render(
            hosted(module, '#/extensions/activity', {
                fleet: {
                    ...fleet,
                    usage: () => (receive) => {
                        receive({ kind: 'waiting', retry: () => undefined });
                        return () => undefined;
                    },
                },
            }),
            async (visitor) => {
                await visitor.see(heading('Extensions'));
            },
        );
        // Then - no second retry in the page, and no stale or guessed load
        expect(result.content.text).not.toContain('Try again');
        expect(result.content.text).not.toContain('Overloaded');
    });

    test('an extension without a tab offers no navigation or promise of a tab', async () => {
        // Given - the catalogue lists installed services without tabs
        const base = fixture('real');
        const result = await component.render(
            hosted(module, '#/extensions/accounts', {
                fleet: {
                    ...base,
                    extensions: (receive) =>
                        base.extensions((read) => {
                            receive(
                                read.kind === 'read'
                                    ? {
                                          ...read,
                                          value: read.value.map((one) => ({ ...one, tab: false })),
                                      }
                                    : read,
                            );
                        }),
                },
            }),
        );
        // Then - only the installation count remains
        expect(result.content.text).toContain('7 installed');
        expect(result.content.text).not.toMatch(/also a tab|Open Accounts on/u);
    });

    test('an installed tab without a reader identifies the machine and has no invented answer', async () => {
        // Given - the only declared tab is a new extension
        const fleet = fixture('real');
        const result = await component.render(
            hosted(module, '#/extensions/reports', {
                fleet: {
                    ...fleet,
                    extensions: (receive) => {
                        receive({
                            kind: 'read',
                            at: 10,
                            kept: false,
                            value: [
                                {
                                    id: 'reports',
                                    name: 'Reports',
                                    icon: 'file',
                                    deviceOnly: UNSERVED,
                                    levels: UNSERVED,
                                    summary: 'Activity reports',
                                    tab: true,
                                },
                            ],
                        });
                        return () => undefined;
                    },
                },
            }),
            async (visitor) => {
                await visitor.see(heading('Extensions'));
            },
        );
        // Then - a named tab and an explicit missing reading
        expect(result.content.text).toContain('Open Reports on Mac Mini');
        expect(result.content.text).toContain('No reading available.');
    });
});
