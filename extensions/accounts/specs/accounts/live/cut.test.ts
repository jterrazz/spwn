import { background, newMachine } from '@spwn/core/engine/extensiontest';
import type { Lasting } from '@spwn/core/engine/extensiontest';
import { accounts } from '@spwn/extensions/accounts';

import { bounded, starting } from '../../../contract/bounded.ts';
import { signIn } from '../../../internal/application/signins.ts';

const who = ['gh', 'api', 'user', '--jq', '.login'] as const;
const login = bounded(870, ['gh', 'auth', 'login', '--web']);
const asked = '! First copy your one-time code: 1A2B-3C4D\n';
const input = { attended: 'false', service: 'gh' } as const;
const ended = 'accounts.machine-ended: dev';

// value: a guest signed out of GitHub whose `gh` signs in as the program handed says.
function guest(program: Lasting) {
    return newMachine('dev', accounts())
        .hosted()
        .answer('', 4, ...who)
        .answer('start one\n', 0, ...starting)
        .lasts(program, ...login);
}

async function refusal(dev: ReturnType<typeof guest>): Promise<string> {
    try {
        await signIn(background(), dev, input);
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('cut', () => {
    test('a sign-in whose machine restarted says the machine ended it', async () => {
        // Given - a code shown, then a machine cut under it, which says another start since
        const dev = guest(async (say) => {
            say(`start one\n${asked}`);
            dev.answer('start two\n', 0, ...starting);
            return await Promise.resolve({ exit: 1, output: '' });
        });

        // Then - the failure is of the machine, not of the program
        await expect(refusal(dev)).resolves.toBe(ended);
    });

    test('a sign-in whose machine says no start in five seconds says the machine ended it', async () => {
        // Given - a code shown, then a machine cut under it, which answers nothing yet
        const dev = guest(async (say) => {
            say(`start one\n${asked}`);
            dev.lasts(
                async (_, signal, pass) => {
                    pass(5000);
                    return await Promise.reject(new Error(String(signal.aborted)));
                },
                ...starting,
            );
            return await Promise.reject(new Error('the connection closed'));
        });

        // Then - it is said so
        await expect(refusal(dev)).resolves.toBe(ended);
    });

    test('a program that fails on a machine still in its start is its own failure', async () => {
        // Given - a program that exits 1 on a machine nobody touched
        const dev = guest(async (say) => {
            say(`start one\n${asked}`);
            return await Promise.resolve({ exit: 1, output: '' });
        });

        // Then - it says its command and its exit
        await expect(refusal(dev)).resolves.toBe(
            'accounts.machine-failed: dev: `gh auth login --web` answered exit 1',
        );
    });

    test('words that name no start are never taken for one', async () => {
        // Given - a machine that answers every command with a refusal of its own
        const dev = guest(async (say) => {
            say('unexpected call: exec dev\n');
            dev.answer('another refusal\n', 0, ...starting);
            return await Promise.resolve({ exit: 64, output: '' });
        });

        // Then - nothing says the machine left its start
        await expect(refusal(dev)).resolves.toBe(
            'accounts.machine-failed: dev: `gh auth login --web` answered exit 64',
        );
    });

    test('the minute a program has to ask begins when its machine answers', async () => {
        // Given - a machine in its first start, which answers after five minutes, and a program quick to ask
        const dev = guest(async (say, signal, pass) => {
            pass(300_000);
            say('start one\n');
            pass(59_999);
            say(asked);
            dev.answer('ada\n', 0, ...who);
            return await Promise.resolve({ exit: signal.aborted ? 1 : 0, output: '' });
        });

        // Then - the sign-in goes on to its end
        await expect(refusal(dev)).resolves.toBe('');
    });

    test('a machine that never answers is said so, and not its program', async () => {
        // Given - a machine that says nothing in the time it has
        const dev = guest(async (_, __, pass) => {
            pass(330_000);
            return await Promise.reject(new Error('ended'));
        });

        // Then - the words name the machine
        await expect(refusal(dev)).resolves.toBe(
            'accounts.machine-failed: dev: the machine did not answer in its time',
        );
    });
});
