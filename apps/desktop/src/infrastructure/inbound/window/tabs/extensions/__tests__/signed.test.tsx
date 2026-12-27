import { button, component, content } from '@jterrazz/test';
import type { ReactElement, ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { describe, expect, test } from 'vitest';

import type { Account } from '../../../../../../application/fleet/exposed.ts';
import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { Read, Served } from '../../../../../../application/fleet/read.ts';
import type { Shell } from '../../../../../../application/gateway/shell.ts';
import { mac } from '../../../parts/__tests__/mac.ts';
import { PageGiven, usePage } from '../../../shell/context.tsx';
import { module as accounts } from '../../accounts/tab.tsx';
import { fixture } from './demo.ts';
import { drawn, heard } from './drawn.tsx';
import type { Heard } from './drawn.tsx';

const MACHINE = 'domekitchen-linux';
const claude: Account = {
    id: 'claude',
    name: 'Claude',
    said: 'Signed out',
    signedIn: false,
    terminal: true,
};

// value: a computer whose accounts are read one answer after the other, the last one again and again. A read asked
// value: again keeps the answer before it until it is told.
function read(...answers: readonly Account[]) {
    let at = 0;
    const fleet: Fleet = {
        ...fixture('unserved'),
        accounts: () => (told) => {
            const value = [answers[Math.min(at, answers.length - 1)] ?? claude];
            at += 1;
            told({ at: 0, kept: false, kind: 'read', value });
            return () => undefined;
        },
    };
    return { fleet, times: () => at };
}

// value: a page inside the app of a Mac.
function Inside({
    children,
    shell,
}: {
    readonly children: ReactNode;
    readonly shell: Shell;
}): ReactElement {
    return <PageGiven.Provider value={{ ...usePage(), shell }}>{children}</PageGiven.Provider>;
}

function tab(fleet: Fleet, got: Heard, { shell }: ReturnType<typeof mac>): ReactElement {
    const { Tab } = accounts;
    return drawn(
        <Inside shell={shell}>
            <Tab machine={MACHINE} />
        </Inside>,
        fleet,
        got,
    );
}

const row = (): string => document.querySelector('.sign-state')?.textContent ?? '';

describe('signed', () => {
    test('an account that signs in at Terminal has the button of a new computer, and no question', async () => {
        // Given - Claude signed out, then signed in by its owner in Terminal
        const got = heard();
        const here = mac();
        const { fleet } = read(claude, { ...claude, said: 'Signed in', signedIn: true });
        let waits = '';
        await component.render(tab(fleet, got, here), async (visitor) => {
            await visitor.click(button('Sign in to Claude'));
            await visitor.see(content('Waiting for you to finish in Terminal.'));
            waits = row();
            here.back();
            await visitor.see(content('Signed in'));
        });

        // Then - Terminal opened once on it, and only the engine said who is signed in
        expect(here.calls).toStrictEqual([`claude on ${MACHINE}`]);
        expect(got.asked).toStrictEqual([]);
        expect(waits).not.toContain('Signed in');
    });

    test('coming back before the end keeps the row, and offers the same button', async () => {
        // Given - an owner who comes back too early
        const here = mac();
        const { fleet, times } = read(claude);
        let said = '';
        await component.render(tab(fleet, heard(), here), async (visitor) => {
            await visitor.click(button('Sign in to Claude'));
            await visitor.see(content('Waiting for you to finish in Terminal.'));
            here.back();
            await visitor.see(button('Sign in to Claude'));
            said = row();
        });

        // Then - the accounts were read again, and the row says what is left
        expect(times()).toBe(2);
        expect(said).toContain('Not signed in yet. Finish in Terminal, or sign in again.');
    });

    test('the row learns the end of the sign-in while the window is behind', async () => {
        // Given - Claude, signed out after a first look, and its sign-in opened once more
        const here = mac();
        const follows: ((read: Read<Served<readonly Account[]>>) => void)[] = [];
        const tell = (one: Account, kept: boolean): void => {
            flushSync(() => {
                follows.at(-1)?.({ at: 0, kept, kind: 'read', value: [one] });
            });
        };
        const fleet: Fleet = {
            ...fixture('unserved'),
            accounts: () => (told) => {
                follows.push(told);
                told({ at: 0, kept: false, kind: 'read', value: [claude] });
                return () => undefined;
            },
        };
        const rows: string[] = [];
        await component.render(tab(fleet, heard(), here), async (visitor) => {
            await visitor.click(button('Sign in to Claude'));
            await visitor.see(content('Waiting for you to finish in Terminal.'));
            here.back();
            await visitor.click(button('Sign in to Claude'));
            await visitor.see(content('Waiting for you to finish in Terminal.'));
            // When - the engine reads by itself, before the end then after it, and nobody comes back
            tell(claude, true);
            tell(claude, false);
            rows.push(row());
            tell({ ...claude, said: 'Signed in', signedIn: true }, false);
            rows.push(row());
        });

        // Then - it still waits for Terminal, then says who is in
        expect(rows[0]).toContain('Waiting for you to finish in Terminal.');
        expect(rows[1]).toContain('Signed in');
    });

    test.each([
        ['with', claude],
        ['without', { id: 'claude', name: 'Claude', said: '', signedIn: false }],
    ] as const)(
        'an account nobody could read, %s its Terminal mark, is offered a check, never a sign-in',
        async (_, one) => {
            // Given - Claude unread
            const { fleet, times } = read({ ...one, said: 'Could not be read', unknown: true });
            let said = '';
            await component.render(tab(fleet, heard(), mac()), async (visitor) => {
                await visitor.click(button('Check again'));
                await visitor.see(button('Check again'));
                said = row();
            });

            // Then - it is read again, and never said signed out
            expect(times()).toBe(2);
            expect(said).toContain('Spwn could not read whether you are signed in to Claude.');
            expect(said).not.toMatch(/Sign in/u);
        },
    );

    test('two accounts signed out are drawn in one shape, whichever way each one signs in', async () => {
        // Given - Claude, which signs in at Terminal, beside GitHub, which does not
        const github: Account = { id: 'gh', name: 'GitHub', said: 'Signed out', signedIn: false };
        const fleet: Fleet = {
            ...fixture('unserved'),
            accounts: () => (told) => {
                told({ at: 0, kept: false, kind: 'read', value: [claude, github] });
                return () => undefined;
            },
        };
        let shapes: readonly string[] = [];
        await component.render(tab(fleet, heard(), mac()), async (visitor) => {
            await visitor.see(button('Sign in…'));
            shapes = [...document.querySelectorAll('.sign-state')].map((one) =>
                [...one.querySelectorAll('.tx, .tx > *, .t3, button')]
                    .map((part) => `${part.tagName}.${part.className}`)
                    .join(' '),
            );
        });

        // Then - the name, what it says under it, then a button of the same size
        expect(shapes).toHaveLength(2);
        expect(shapes[1]).toBe(shapes[0]);
    });

    test('returns that come while the accounts are read are answered by one more read after it', async () => {
        // Given - accounts that take their time to be read again
        const here = mac();
        const answers: (() => void)[] = [];
        const third = Promise.withResolvers<undefined>();
        let times = 0;
        const fleet: Fleet = {
            ...fixture('unserved'),
            accounts: () => (told) => {
                times += 1;
                if (times === 3) {
                    third.resolve(undefined);
                }
                told({ at: 0, kept: times > 1, kind: 'read', value: [claude] });
                answers.push(() => {
                    told({ at: 0, kept: false, kind: 'read', value: [claude] });
                });
                return () => undefined;
            },
        };
        const reads: number[] = [];
        await component.render(tab(fleet, heard(), here), async (visitor) => {
            await visitor.click(button('Sign in to Claude'));
            await visitor.see(content('Waiting for you to finish in Terminal.'));
            here.back();
            await visitor.see(content('Checking whether you are signed in to Claude.'));
            // invariant: each return is drawn before the next one, so a second read would have begun.
            flushSync(here.back);
            flushSync(here.back);
            reads.push(times);
            answers.at(-1)?.();
            await third.promise;
            answers.at(-1)?.();
            await visitor.see(button('Sign in to Claude'));
            reads.push(times);
        });

        // Then - none beside the one that runs, then a single one for the two others
        expect(reads).toStrictEqual([2, 3]);
    });
});
