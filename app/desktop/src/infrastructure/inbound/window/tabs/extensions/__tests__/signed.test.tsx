import { button, component, content } from '@jterrazz/test';
import type { ReactElement, ReactNode } from 'react';
import { describe, expect, test } from 'vitest';

import type { Account } from '../../../../../../application/fleet/exposed.ts';
import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { Shell } from '../../../../../../application/gateway/shell.ts';
import { mac } from '../../../parts/__tests__/mac.ts';
import { PageGiven, usePage } from '../../../shell/context.tsx';
import { module as accounts } from '../../accounts/tab.tsx';
import { fixture } from './demo.ts';
import { drawn, heard } from './drawn.tsx';
import type { Heard } from './drawn.tsx';

const MACHINE = 'development-linux';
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
        await component.render(
            tab(fleet, got, here),
            async (visitor) => {
                await visitor.click(button('Sign in to Claude'));
                await visitor.see(content('Waiting for you to finish in Terminal.'));
                waits = row();
                here.back();
                await visitor.see(content('Signed in'));
            },
        );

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
        await component.render(
            tab(fleet, heard(), here),
            async (visitor) => {
                await visitor.click(button('Sign in to Claude'));
                await visitor.see(content('Waiting for you to finish in Terminal.'));
                here.back();
                await visitor.see(button('Sign in to Claude'));
                said = row();
            },
        );

        // Then - the accounts were read again, and the row says what is left
        expect(times()).toBe(2);
        expect(said).toContain('Not signed in yet. Finish in Terminal, or sign in again.');
    });

    test('an account nobody could read is offered a check, never a sign-in', async () => {
        // Given - Claude unread
        const { fleet } = read({ ...claude, said: 'Could not be read', unknown: true });
        let said = '';
        await component.render(
            tab(fleet, heard(), mac()),
            async (visitor) => {
                await visitor.see(button('Check again'));
                said = row();
            },
        );

        // Then - it is not said signed out
        expect(said).toContain('Spwn could not read whether you are signed in to Claude.');
        expect(said).not.toContain('Sign in to Claude');
    });
});
