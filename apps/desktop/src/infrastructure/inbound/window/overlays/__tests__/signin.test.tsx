import { button, component, content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet, Ran } from '../../../../../application/fleet/gateway.ts';
import type { Call, Operation } from '../../../../../application/fleet/model.ts';
import type { Opened } from '../../../../../application/gateway/shell.ts';
import { mac } from '../../parts/__tests__/mac.ts';
import { usePage } from '../../shell/context.tsx';
import { Overlaid } from '../overlaid.tsx';
import { STANDS } from '../standing.ts';
import { copying, fleetOf, heldPresses, NOW, stood } from './world.ts';

const ADDRESS = 'https://github.com/login/device';
const CODE = 'WDJB-MJHT';
const DEV = 'domekitchen-linux';
const SIGN_IN: Call = {
    inputs: { account: 'gh', on: DEV },
    name: 'accounts.sign-in',
    windowService: 'GitHub',
};
const TITLE = `Sign ${DEV} in to GitHub`;
const DONE = 'domekitchen-linux is signed in to GitHub as ada';

type Asked = {
    readonly inputs: Call['inputs'];
    readonly end: (ran: Ran) => void;
    readonly tell: (shown?: Operation['shown']) => void;
};

// value: a fleet whose sign-ins tell and end when the proof says so; the ones asked and the ids cancelled are kept.
function held() {
    const asked: Asked[] = [];
    const cancelled: string[] = [];
    const fleet: Fleet = {
        ...fleetOf(),
        built: () => true,
        run: async (call, _answer, _given, progress) => {
            if (call.name === 'operations.cancel') {
                cancelled.push(String(call.inputs.id));
                return { kind: 'done', said: 'Cancelled' };
            }
            if (call.name !== 'accounts.sign-in') {
                return { kind: 'refused', said: 'Another act failed' };
            }
            const { promise, resolve } = Promise.withResolvers<Ran>();
            const id = `op-${String(asked.length)}`;
            asked.push({
                inputs: call.inputs,
                end: resolve,
                tell: (shown) => {
                    const operation: Operation = {
                        cancellable: true,
                        id,
                        label: `Signing in on ${DEV}`,
                        spawn: false,
                        started: NOW,
                        step: 0,
                        stepStarted: NOW,
                        steps: [],
                        target: DEV,
                    };
                    progress?.({ ...operation, ...(shown === undefined ? {} : { shown }) }, 0);
                },
            });
            return await promise;
        },
    };
    return { asked, cancelled, fleet };
}

function Page() {
    const { begin, fleet } = usePage();
    const run = (call: Call) => () => {
        begin(async () => {
            await fleet.run(call, { kind: 'yes' });
        });
    };
    return (
        <>
            <button onClick={run(SIGN_IN)} type="button">
                Sign in
            </button>
            <button onClick={run({ inputs: {}, name: 'upkeep.set' })} type="button">
                Fail
            </button>
        </>
    );
}

const page = { address: ADDRESS, code: CODE };
const sheet = () => document.querySelector('.sheet')?.textContent ?? '';
const notice = () => document.querySelector('aside[aria-label="Action result"]')?.textContent;

function drawn(fleet: Fleet, open?: (address: string) => Promise<Opened>) {
    globalThis.history.replaceState(null, '', '#/machines');
    return (
        <Overlaid
            clock={() => NOW}
            fleet={fleet}
            pages={[{ Page, routes: ['machines'] }]}
            tabs={[]}
            {...(open === undefined ? {} : { shell: { ...mac().shell, page: open } })}
        />
    );
}

// invariant: the owner signs a machine in without leaving the window: the code and the page are drawn while the
// invariant: provider's program waits, and the code is on no screen once it is used, expired or cancelled.
describe('signin', () => {
    test('the code is drawn while the provider waits, is copied, its page opened, and the end is said by itself', async () => {
        // Given - a sign-in asked from a page, in the app
        const { asked, fleet } = held();
        const [copied, opened, seen]: [string[], string[], string[]] = [[], [], []];
        const open = async (address: string): Promise<Opened> => {
            opened.push(address);
            return await Promise.resolve({ state: 'done' });
        };

        // When - its provider shows a code, the owner copies it and opens the page, then the code is used
        await copying(copied, true, async () => {
            await component.render(drawn(fleet, open), async (visitor) => {
                await visitor.click(button('Sign in', { exact: true }));
                await visitor.see(content('Asking GitHub…'));
                asked[0]?.tell();
                asked[0]?.tell(page);
                await visitor.see(content('Waiting for GitHub'));
                seen.push(sheet());
                await visitor.click(button('Copy'));
                await visitor.see(content('Copied'));
                await visitor.click(button('Open'));
                asked[0]?.tell();
                await visitor.see(content('Reading who signed in…'));
                seen.push(sheet());
                asked[0]?.end({ kind: 'done', said: DONE });
                await visitor.see(content(DONE));
                seen.push(sheet(), String(notice()));
                await visitor.click(button('Done'));
                seen.push(sheet());
            });
        });

        // Then - the code was drawn only while it could be used, and the result is said once, in the sheet
        expect(seen[0]).toContain(`${CODE}Copy`);
        expect(seen[0]).toContain('github.com/login/device');
        expect(seen.slice(1).filter((one) => one.includes(CODE))).toStrictEqual([]);
        expect(seen.slice(-2)).toStrictEqual(['undefined', '']);
        expect([copied, opened]).toStrictEqual([[CODE], [ADDRESS]]);
    });

    test('a code that expired is said, and one button asks for a new one', async () => {
        // Given - a code nobody used
        const { asked, fleet } = held();
        let late = '';
        await component.render(drawn(fleet), async (visitor) => {
            await visitor.click(button('Sign in', { exact: true }));
            asked[0]?.tell(page);
            await visitor.see(content('Waiting for GitHub'));
            asked[0]?.end({ expired: true, kind: 'refused', said: 'the code expired' });
            await visitor.see(content('The code expired before it was used.'));
            late = sheet();

            // When - the owner asks again
            await visitor.click(button('Get a new code'));
            asked[1]?.tell({ address: ADDRESS, code: 'ABCD-1234' });
            await visitor.see(content('ABCD-1234'));
        });

        // Then - the old code had left the screen
        expect(late).not.toContain(CODE);
        expect(asked).toHaveLength(2);
    });

    test('a sign-in that failed can be retried on the same machine from its refusal', async () => {
        // Given - a provider whose program ended badly
        const { asked, fleet } = held();
        const said = 'GitHub could not sign in: it ended with exit 1. Sign in again.';
        let remaining: string | undefined;
        await component.render(drawn(fleet), async (visitor) => {
            await visitor.click(button('Sign in', { exact: true }));
            asked[0]?.end({ kind: 'refused', said });
            await visitor.see(content(said));

            // When - retry from the refusal and finish signing in
            await visitor.click(button('Try again'));
            await visitor.see(content('Asking GitHub…'));
            asked[1]?.end({ kind: 'done', said: DONE });
            await visitor.see(content(DONE));
            await visitor.click(button('Done'));
            remaining = sheet();
        });

        // Then - both attempts used the same guest and provider and the owner is back on the page
        expect(asked.map(({ inputs }) => inputs)).toStrictEqual([
            { account: 'gh', on: 'domekitchen-linux' },
            { account: 'gh', on: 'domekitchen-linux' },
        ]);
        expect(remaining).toBe('');
    });

    test.each(['before', 'after'])(
        'a cancel pressed %s the engine named the sign-in ends it on the machine, and says so as no failure',
        async (when) => {
            // Given - a sign-in that runs
            const { asked, cancelled, fleet } = held();
            const seen: unknown[] = [];
            await component.render(drawn(fleet), async (visitor) => {
                await visitor.click(button('Sign in', { exact: true }));
                if (when === 'after') {
                    asked[0]?.tell(page);
                    await visitor.see(content('Waiting for GitHub'));
                }

                // When - it is cancelled
                await visitor.click(button('Cancel'));
                await visitor.see(content('Cancelling…'));
                seen.push(sheet().includes(CODE));
                asked[0]?.tell(page);
                asked[0]?.end({ cancelled: true, kind: 'refused', said: 'cancelled' });
                await visitor.gone(content(TITLE));
                const alert = document.querySelector('[role="alert"]');
                seen.push(notice()?.includes('Sign-in cancelled'), alert);
            });

            // Then - the engine was asked once, and the end is said with nothing to read as a refusal
            expect(cancelled).toStrictEqual(['op-0']);
            expect(seen).toStrictEqual([false, true, null]);
        },
    );

    test.each([
        { end: { kind: 'done', said: DONE }, what: 'signed in all the same' },
        {
            end: { kind: 'refused', lasting: true, said: 'The machine did not confirm it.' },
            what: 'is not known to have ended',
        },
    ] as const)('a cancelled sign-in that $what is said in its sheet', async ({ end }) => {
        // Given - a sign-in cancelled while its code is shown
        const { asked, fleet } = held();
        let after = '';
        await component.render(drawn(fleet), async (visitor) => {
            await visitor.click(button('Sign in', { exact: true }));
            asked[0]?.tell(page);
            await visitor.see(content('Waiting for GitHub'));
            await visitor.click(button('Cancel'));
            await visitor.see(content('Cancelling…'));

            // When - it ends that way
            asked[0]?.end(end);
            await visitor.see(content(end.said));
            after = sheet();
        });

        // Then - the sheet stays with those words, and no code
        expect(after).toContain(end.said);
        expect(after).not.toContain(CODE);
    });

    test('a sign-in whose sheet is closed goes on, is found again by its button, and says its end as a notice', async () => {
        // Given - a code on screen
        const { asked, cancelled, fleet } = held();
        let again = '';
        await component.render(drawn(fleet), async (visitor) => {
            await visitor.click(button('Sign in', { exact: true }));
            asked[0]?.tell(page);
            await visitor.see(content('Waiting for GitHub'));

            // When - the sheet is closed, opened by the same button, closed again, and the code is used
            await visitor.press('Escape');
            await visitor.gone(content(TITLE));
            await visitor.click(button('Sign in', { exact: true }));
            await visitor.see(content('Waiting for GitHub'));
            again = sheet();
            await visitor.press('Escape');
            await visitor.gone(content(TITLE));
            asked[0]?.end({ kind: 'done', said: DONE });
            await visitor.see(content(DONE));
        });

        // Then - one sign-in ran, and its code was still there
        expect(again).toContain(CODE);
        expect([asked.length, cancelled]).toStrictEqual([1, []]);
    });

    test('a sign-in takes away the notice of the one before it, and leaves the refusal of another act', async () => {
        // Given - the notices of an act that failed, and of a sign-in that failed once its sheet was closed
        const { asked, fleet } = held();
        const seen: unknown[] = [];
        await component.render(drawn(fleet), async (visitor) => {
            await visitor.click(button('Fail'));
            await visitor.see(content('Another act failed'));
            await visitor.click(button('Sign in', { exact: true }));
            await visitor.see(content('Asking GitHub…'));
            await visitor.press('Escape');
            await visitor.gone(content(TITLE));
            asked[0]?.end({ kind: 'refused', said: 'GitHub could not sign in' });
            await visitor.see(content('GitHub could not sign in'));

            // When - the sign-in is asked for again
            await visitor.click(button('Sign in', { exact: true }));
            await visitor.see(content('Asking GitHub…'));
            seen.push(
                document.body.textContent.includes('GitHub could not sign in'),
                document.body.textContent.includes('Another act failed'),
            );
        });

        // Then - the first is gone, and the other is still to be read
        expect(seen).toStrictEqual([false, true]);
    });

    test('a Return pressed twice on a new code never answers the button that takes its place', async () => {
        // Given - a code that expired, its sheet standing
        const { asked, cancelled, fleet } = held();
        using presses = heldPresses();
        await component.render(drawn(fleet), async (visitor) => {
            await visitor.click(button('Sign in', { exact: true }));
            asked[0]?.end({ expired: true, kind: 'refused', said: 'the code expired' });
            await visitor.see(button('Get a new code'));
            await stood();
            presses.advance(STANDS);

            // When - Return is pressed twice, the second time on what the first drew
            await visitor.press('Enter');
            await visitor.see(content('Asking GitHub…'));
            await visitor.press('Enter');
            await stood();
            asked[1]?.tell(page);
            await visitor.see(content('Waiting for GitHub'));
        });

        // Then - one code was asked for, and nothing was cancelled
        expect([asked.length, cancelled]).toStrictEqual([2, []]);
    });

    test.each(['stands', 'was closed'])(
        'a refusal that names a command is drawn with its Copy when the sheet %s',
        async (when) => {
            // Given - a sign-in that runs
            const { asked, fleet } = held();
            const said = 'GitHub did not answer · run `gh auth login --web` on the machine';
            let read: string | undefined = '';
            await component.render(drawn(fleet), async (visitor) => {
                await visitor.click(button('Sign in', { exact: true }));
                await visitor.see(content('Asking GitHub…'));
                if (when === 'was closed') {
                    await visitor.press('Escape');
                    await visitor.gone(content(TITLE));
                }

                // When - it is refused
                asked[0]?.end({ kind: 'refused', said });
                await visitor.see(button('Copy the command'));
                read = when === 'stands' ? sheet() : notice();
            });

            // Then - the command is there, in a window that still stands
            expect(read).toContain('gh auth login --web');
        },
    );

    test('a sheet that closes gives the focus back to the button that opened it', async () => {
        // Given - a sign-in under way
        const { fleet } = held();
        let focused = '';
        await component.render(drawn(fleet), async (visitor) => {
            await visitor.click(button('Sign in', { exact: true }));
            await visitor.see(content('Asking GitHub…'));

            // When - its sheet is closed by Escape
            await visitor.press('Escape');
            await visitor.gone(content(TITLE));
            await stood();
            focused = document.activeElement?.textContent ?? '';
        });

        // Then - the button has the focus
        expect(focused).toBe('Sign in');
    });
});
