import { component, heading } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Shell as Held, Noticed } from '../../../../../application/gateway/shell.ts';
import { HOME } from '../../../../../application/routes/route.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import type { PageModule } from '../modules.ts';
import { noticedAt } from '../noticed.ts';
import { Shell } from '../shell.tsx';
import { FLEET, SHOWN } from './shown.ts';

function Named({ route }: { readonly route: Route }): ReactElement {
    return <h1>{route.page}</h1>;
}

const PAGES: readonly PageModule[] = [
    { Page: Named, routes: ['overview', 'machine', 'journal', 'machines'] },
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
});
