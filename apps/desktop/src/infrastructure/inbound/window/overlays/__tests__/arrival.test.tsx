import { button, content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Ran } from '../../../../../application/gateway/shell.ts';
import { signedIn } from './accounts.ts';
import { spawn } from './pressed.tsx';

// value: a Mac whose app runs one command in a computer and opens its terminal.
const WORKED: Ran = {
    cut: false,
    ended: false,
    exit: 0,
    output: 'drafts\n',
    said: '',
    state: 'ran',
};

function mac(ran = WORKED) {
    const calls: string[] = [];
    const shell = {
        app: 'Spwn',
        system: 'macos',
        allow: () => undefined,
        drawn: () => undefined,
        keep: () => undefined,
        kept: () => undefined,
        exec: async (machine: string, command: readonly string[]) => {
            calls.push(`${machine}: ${command.join(' ')}`);
            return await Promise.resolve(ran);
        },
        terminal: async (machine: string) => {
            calls.push(`terminal ${machine}`);
            return await Promise.resolve({ state: 'done' } as const);
        },
    } as const;
    return { calls, shell };
}

const page = (): string => document.querySelector('main')?.textContent ?? '';
const leads = (): readonly (null | string)[] =>
    [...document.querySelectorAll('main .btn.pri')].map((one) => one.textContent);

describe('arrival', () => {
    test('one press lands on what the computer can do, what waits and one first act', async () => {
        // Given - a job whose own work waits for an account
        const { shell } = mac();
        let [seen, first]: [string, readonly (null | string)[]] = ['', []];
        await spawn(
            'sign-in',
            async (visitor) => {
                await visitor.see(button('See it work'));
                [seen, first] = [page(), leads()];
            },
            1,
            shell,
        );

        // Then - in the engine's own words, with a single leading button
        expect(seen).toContain('Ready. Fixes a small program. No account needed.');
        expect(seen).toMatch(
            /What it can doReview a change before it ships\..*Waiting for youClaude/u,
        );
        expect(seen).not.toContain('claude auth login');
        expect(first).toStrictEqual(['See it work']);
    });

    test('the sample runs in that computer and shows what it wrote, then the sign-in leads', async () => {
        // Given - the first act pressed
        const { calls, shell } = mac();
        let first: readonly (null | string)[] = [];
        await spawn(
            'sign-in',
            async (visitor) => {
                await visitor.click(button('See it work'));
                await visitor.see(content('drafts'));
                first = leads();
            },
            1,
            shell,
        );

        // Then - one command, by the id of the computer
        expect(calls).toStrictEqual(['lab-2: sh -c PATH="$HOME/.local/bin:$PATH" exec job-sample']);
        expect(first).toStrictEqual(['Sign in']);
    });

    test.each([
        [{ state: 'refused', why: 'It is stopped.' }, 'It is stopped.'],
        [
            { cut: false, ended: false, exit: 1, output: '', said: 'no file', state: 'ran' },
            'The sample stopped on an error.no file',
        ],
        [{ cut: false, ended: true, output: '', said: '', state: 'ran' }, 'It took too long'],
    ] as const)('a sample that does not end well never says it worked (%#)', async (ran, says) => {
        // Given - a command that fails its own way
        const { shell } = mac(ran);
        let seen = '';
        await spawn(
            'sign-in',
            async (visitor) => {
                await visitor.click(button('See it work'));
                await visitor.see(button('Run it again'));
                seen = page();
            },
            1,
            shell,
        );

        // Then - why, in plain words
        expect(seen).toContain(says);
        expect(seen).not.toContain('It worked');
    });

    test('a sign-in opens the terminal, gives its command and goes once the check reads it', async () => {
        // Given - an owner who signs in on the second try
        const { calls, shell } = mac();
        let [command, still, after] = ['', '', ''];
        await spawn(
            'sign-in',
            async (visitor) => {
                await visitor.click(button('Sign in to Claude'));
                command = page();
                await visitor.click(button('Check again'));
                await visitor.see(content('Still signed out.'));
                still = page();
                signedIn.add('lab-2');
                await visitor.click(button('Check again'));
                await visitor.gone(content('Waiting for you'));
                after = page();
                signedIn.clear();
            },
            1,
            shell,
        );

        // Then - the window holds no secret and claims nothing before the check
        expect(calls).toStrictEqual(['terminal lab-2']);
        expect(command).toContain(
            'Paste this in the terminal, press Return and follow what it says.claude auth login',
        );
        expect(still).toContain('Claude');
        expect(after).toContain('Ready.');
    });

    test('an engine that says nothing of the job leaves the page short, never made up', async () => {
        // Given - a job that says its summary alone, and no way to run a command
        let [seen, first]: [string, readonly (null | string)[]] = ['', []];
        await spawn('', async (visitor) => {
            await visitor.see(button('Open terminal'));
            [seen, first] = [page(), leads()];
        });

        // Then - its summary, its terminal, and no empty title
        expect(seen).toContain('Ready. Build software.');
        expect(seen).not.toMatch(/Works right away|Waiting for you|What it can do|See it work/u);
        expect(first).toStrictEqual(['Open terminal']);
    });

    test('the full page of the computer is one press away', async () => {
        // Given - a computer just ready
        let seen = '';
        await spawn('', async (visitor) => {
            await visitor.click(content('Programs and details'));
            await visitor.click(button('Open its full page'));
            await visitor.gone(content('Programs and details'));
            seen = page();
        });

        // Then - its usual page, with nothing left to continue
        expect(seen).toContain('Lab');
        expect(seen).not.toContain('Continue');
    });

    // value: orders in which the answers of one engine reach the window.
    test.each([1, 3, 5, 10])(
        'a computer the press just made offers no second way forward, in order %i',
        async (seed) => {
            // Given - the list and the operation both tell of the computer before the press has its answer
            let seen = '';
            await spawn(
                'unanswered',
                async (visitor) => {
                    await visitor.see(content('Starting'));
                    seen = page();
                },
                seed,
            );

            // Then - the press still holds it
            expect(seen).not.toContain('Continue');
        },
    );

    test('a computer being made already says what it will be able to do', async () => {
        // Given - a start the engine has not answered yet
        let seen = '';
        await spawn('held', async (visitor) => {
            await visitor.see(content('What it will be able to do'));
            seen = document.querySelector('.crumbs')?.textContent ?? '';
        });

        // Then - under its own name in the path
        expect(seen).toContain('Lab');
    });

    test('a sign-in done in the terminal while another page is open is read on the way back', async () => {
        // Given - an owner who opens the terminal, then the Library, and signs in there
        const { shell } = mac();
        let end = '';
        await spawn(
            'sign-in',
            async (visitor) => {
                await visitor.click(button('Sign in to Claude'));
                await visitor.see(button('Check again'));
                await visitor.click(button('Machinefiles'));
                await visitor.click(button('Browse templates', { exact: false }));
                await visitor.see(content('Build software.'));
                signedIn.add('lab-2');
                globalThis.history.go(-2);
                await visitor.see(content('Signed in'));
                end = page();
            },
            1,
            shell,
        );
        signedIn.clear();

        // Then - nothing waits for its owner any more
        expect(end).not.toContain('Waiting for you');
    });
});
