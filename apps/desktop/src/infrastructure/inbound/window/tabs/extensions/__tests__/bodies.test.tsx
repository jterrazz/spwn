import { component, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { isUnserved, UNSERVED } from '../../../../../../application/fleet/read.ts';
import { module } from '../../../pages/extensions/page.tsx';
import { hosted } from '../../../pages/journal/__tests__/hosted.tsx';
import { ExtensionTab } from '../extension.tsx';
import { fixture, silent, unread } from './demo.ts';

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
        { place: 'mac-mini', whose: 'Mac mini' },
        { place: 'domekitchen-linux', whose: 'this machine' },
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

    test.each(['accounts', 'network', 'storage', 'usage'])(
        'the %s tab of a stopped machine says so once, and asks it nothing',
        async (id) => {
            // Given - a machine that is stopped, whose engine would refuse to read it
            const asked: string[] = [];
            const refuses = (name: string) => () => {
                asked.push(name);
                return unread<never>(
                    'what listens on it could not be read: tmp-bench9: tmp-bench9',
                );
            };
            const Page = () => <ExtensionTab id={id} machine="tmp-bench9" />;
            const result = await component.render(
                hosted({ Page, routes: ['machine'] }, `#/machine/tmp-bench9/${id}`, {
                    fleet: {
                        ...fixture(),
                        accounts: refuses('accounts'),
                        network: refuses('network'),
                        standing: () => silent<never>(),
                        storage: refuses('storage'),
                        usage: refuses('usage'),
                    },
                }),
                async (visitor) => {
                    await visitor.see(heading('This machine is stopped.'));
                },
            );
            const { text } = result.content;

            // Then - one calm sentence with what to do, no failure, no name and no other try
            expect(text.match(/This machine is stopped\./gu)).toHaveLength(1);
            expect(text).toContain('Start it to see what it holds.');
            expect(text).not.toMatch(/could not be read|Read again|tmp-bench9: /u);
            expect(asked).toStrictEqual([]);
        },
    );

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
        expect(result.content.text).toContain('7 extensions installed');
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
