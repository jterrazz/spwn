import { button, component, heading } from '@jterrazz/test';
import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { describe, expect, test } from 'vitest';

import type { Device } from '../../../../../application/fleet/model.ts';
import type { Read } from '../../../../../application/fleet/read.ts';
import type { Shell as Held, Noticed } from '../../../../../application/gateway/shell.ts';
import { HOME } from '../../../../../application/routes/route.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { shellOf } from '../fleet.ts';
import type { PageModule } from '../modules.ts';
import { noticedAt } from '../noticed.ts';
import { Shell } from '../shell.tsx';
import { FLEET, SHOWN } from './shown.ts';

function Named({ route }: { readonly route: Route }): ReactElement {
    return <h1>{route.page}</h1>;
}

const PAGES: readonly PageModule[] = [
    { Page: Named, routes: ['overview', 'machine', 'journal', 'settings', 'machines'] },
];

// value: a shell of the process that hears each notice clicked, and those that listen to it now.
function hearing(): { readonly heard: Set<(about: Noticed) => void>; readonly shell: Held } {
    const heard = new Set<(about: Noticed) => void>();
    return {
        heard,
        shell: {
            allow: () => undefined,
            app: 'Spwn',
            drawn: () => undefined,
            keep: () => undefined,
            kept: () => undefined,
            noticed: (then) => {
                heard.add(then);
                return () => {
                    heard.delete(then);
                };
            },
            system: 'macos',
        },
    };
}

type Arrival = { read: () => void };

const arriving = (): Arrival => ({ read: () => undefined });

// value: the window whose machines are read only once told, and read again each time they are.
function Arriving(props: { readonly arrival: Arrival; readonly shell: Held }): ReactElement {
    const [read, setRead] = useState(0);
    const { arrival, shell } = props;
    useEffect(() => {
        arrival.read = () => {
            setRead((times) => times + 1);
        };
    }, [arrival]);
    return (
        <Shell
            clock={() => 0}
            find={() => undefined}
            fleet={FLEET}
            pages={PAGES}
            shell={shell}
            tabs={[]}
            view={read > 0 ? { ...SHOWN } : { ...SHOWN, devices: [], reading: true }}
        />
    );
}

describe('noticed', () => {
    test('each notice leads to what it speaks of, and one of a machine not drawn to all the needs', () => {
        // Given - an act that ended, a need of a machine by its name, of a device by its name, and of one not drawn
        const abouts: readonly Noticed[] = [
            { kind: 'act-ended' },
            { kind: 'need', machine: 'web-server' },
            { kind: 'need', machine: 'Mac mini' },
            { kind: 'need', machine: 'gone' },
            { kind: 'need' },
        ];

        // Then - the journal, the two pages, and the Command post
        expect(abouts.map((about) => noticedAt(about, SHOWN))).toStrictEqual([
            { page: 'journal', query: {} },
            { machine: 'web-server', page: 'machine', tab: 'overview' },
            { machine: 'mac-mini', page: 'machine', tab: 'overview' },
            HOME,
            HOME,
        ]);
    });

    test('a notice clicked opens its page over the one the window was left on', async () => {
        // Given - the window on Machines, in a process that hears the notices
        globalThis.history.replaceState(null, '', '#/machines');
        const { heard, shell } = hearing();

        // When - the notice of an act is clicked, then the one of a machine's need
        const result = await component.render(
            <Shell
                clock={() => 0}
                find={() => undefined}
                fleet={FLEET}
                pages={PAGES}
                shell={shell}
                tabs={[]}
                view={SHOWN}
            />,
            async (visitor) => {
                await visitor.see(heading('machines'));
                for (const then of heard) {
                    then({ kind: 'act-ended' });
                }
                await visitor.see(heading('journal'));
                for (const then of heard) {
                    then({ kind: 'need', machine: 'web-server' });
                }
                await visitor.see(heading('machine'));
            },
        );

        // Then - the machine's page is open, and one listener was ever there
        expect(globalThis.location.hash).toContain('web-server');
        expect(heard.size).toBeLessThanOrEqual(1);
        expect(result.errors.text).toBe('');
    });

    test.each([
        ['opens its machine', 'web-server', 'machine'],
        ['leads to the Command post for a machine that is gone', 'gone', 'overview'],
    ])(
        'a notice clicked before the machines are read %s once they are',
        async (_leads, machine, page) => {
            // Given - the app opened by a click, on Machines, its machines not read yet
            globalThis.history.replaceState(null, '', '#/machines');
            const { heard, shell } = hearing();
            const arrival = arriving();

            // When - the notice is handed, then the machines are read
            const result = await component.render(
                <Arriving arrival={arrival} shell={shell} />,
                async (visitor) => {
                    await visitor.see(heading('machines'));
                    for (const then of heard) {
                        then({ kind: 'need', machine });
                    }
                    await visitor.see(heading('machines'));
                    arrival.read();
                    await visitor.see(heading(page));
                },
            );

            // Then - the window is on that page
            expect(result.errors.text).toBe('');
        },
    );

    test('a notice clicked before the machines are read is opened once, and never again at the next read', async () => {
        // Given - the app opened by a click on Machines, whose page opened once its machines were read
        globalThis.history.replaceState(null, '', '#/machines');
        const { heard, shell } = hearing();
        const arrival = arriving();

        // When - the person goes back to Machines, and the machines are read again
        await component.render(<Arriving arrival={arrival} shell={shell} />, async (visitor) => {
            await visitor.see(heading('machines'));
            for (const then of heard) {
                then({ kind: 'need', machine: 'web-server' });
            }
            arrival.read();
            await visitor.see(heading('machine'));
            await visitor.click(button('Machines'));
            await visitor.see(heading('machines'));
            flushSync(arrival.read);
        });

        // Then - the window stays where the person is
        expect(globalThis.location.hash).toBe('#/machines');
    });

    test.each([
        ['elsewhere', ['Settings'], '#/settings'],
        ['elsewhere and back', ['Settings', 'Machines'], '#/machines'],
    ])(
        'a notice clicked before the machines are read is dropped once the person goes %s',
        async (_where, pages, last) => {
            // Given - the app opened by a click, on Machines, its machines not read yet
            globalThis.history.replaceState(null, '', '#/machines');
            const { heard, shell } = hearing();
            const arrival = arriving();

            // When - the person moves by themselves, then the machines are read
            await component.render(
                <Arriving arrival={arrival} shell={shell} />,
                async (visitor) => {
                    await visitor.see(heading('machines'));
                    for (const then of heard) {
                        then({ kind: 'need', machine: 'web-server' });
                    }
                    for (const page of pages) {
                        await visitor.click(button(page));
                        await visitor.see(heading(page.toLowerCase()));
                    }
                    flushSync(arrival.read);
                },
            );

            // Then - nothing takes them away
            expect(globalThis.location.hash).toBe(last);
        },
    );

    test('the last known machines may still miss one while they are read again, never once that failed', () => {
        // Given - no answer but the devices: kept while they are read again, kept as that failed, and read
        const waiting: Read<never> = { kind: 'waiting' };
        const read = { at: 0, kept: true, kind: 'read', value: [] } as const;
        const devices: readonly Read<readonly Device[]>[] = [
            { ...read, refresh: waiting },
            { ...read, refresh: { kind: 'unread', said: 'cut' } },
            { ...read, kept: false },
        ];
        const rest = {
            engine: waiting,
            extensions: waiting,
            health: waiting,
            library: waiting,
            needs: waiting,
            operations: waiting,
        };

        // Then - only the first may miss a machine
        expect(devices.map((one) => shellOf({ ...rest, devices: one }, 0).reading)).toStrictEqual([
            true,
            undefined,
            undefined,
        ]);
    });
});
