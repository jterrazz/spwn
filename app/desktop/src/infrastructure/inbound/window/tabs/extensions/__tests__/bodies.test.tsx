import { component, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { isUnserved, UNSERVED } from '../../../../../../application/fleet/read.ts';
import { module } from '../../../pages/extensions/page.tsx';
import { hosted } from '../../../pages/journal/__tests__/hosted.tsx';
import { ExtensionTab } from '../extension.tsx';
import { fixture } from './demo.ts';

const activity: typeof module = {
    Page: () => <ExtensionTab id="usage" machine="This Mac" />,
    routes: ['machine'],
};

describe('bodies', () => {
    test('the current figure and its chart leave a silent read to the one notice of the shell', async () => {
        // Given - an Activity request slow enough to offer its retry
        const fleet = fixture('real');
        const result = await component.render(
            hosted(activity, '#/machine/This%20Mac/usage', {
                fleet: {
                    ...fleet,
                    usage: () => (receive) => {
                        receive({ kind: 'waiting', retry: () => undefined });
                        return () => undefined;
                    },
                },
            }),
        );
        // Then - no second retry in the page, and no stale or guessed load
        expect(result.content.text).not.toContain('Try again');
        expect(result.content.text).not.toContain('Overloaded');
    });

    test.each([
        { place: 'mac-mini', whose: 'this Mac' },
        { place: 'development-linux', whose: 'this machine' },
    ])('the load of $place is measured against what $whose can handle', async (given) => {
        // Given - the Activity of a place whose cores are known
        const base = fixture();
        const Page = () => <ExtensionTab id="usage" machine={given.place} />;
        const result = await component.render(
            hosted({ Page, routes: ['machine'] }, `#/machine/${given.place}/usage`, {
                fleet: {
                    ...base,
                    extensions: (receive) =>
                        base.extensions((read) => {
                            receive(
                                read.kind === 'read'
                                    ? {
                                          ...read,
                                          value: read.value.map((one) =>
                                              one.id === 'usage' ? { ...one, id: 'activity' } : one,
                                          ),
                                      }
                                    : read,
                            );
                        }),
                    usage: (id, metric, span) => (receive) =>
                        base.usage(
                            id,
                            metric,
                            span,
                        )((read) => {
                            receive(
                                read.kind === 'read' && !isUnserved(read.value)
                                    ? { ...read, value: { ...read.value, cores: 8 } }
                                    : read,
                            );
                        }),
                },
            }),
            async (visitor) => {
                await visitor.see(heading('Load'));
            },
        );

        // Then - the sentence names the place it is on
        expect(result.content.text).toContain(`more work than ${given.whose} can handle at once`);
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
        expect(result.content.text).not.toMatch(/also a tab|Open on/u);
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
        // Then - what it is for and the way to it, and no reading claimed
        expect(result.content.text.replaceAll(/\s+/gu, ' ')).toContain(
            'Reports Activity reports Open on Mac Mini',
        );
    });
});
