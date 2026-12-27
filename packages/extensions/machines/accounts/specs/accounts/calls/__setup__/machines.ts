import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { ubuntu } from '@spwn/core/engine/extensiontest/systems';
import { failed, Mode } from '@spwn/core/extension';
import { accounts } from '@spwn/extensions/accounts';

import { bounded, ending, starting } from '../../../../contract/bounded.ts';
import { grounded } from '../../__setup__/planted.ts';
import { elsewhere, resting, waiting } from './lasting.ts';

const hosts = 'github.com:\n    oauth_token: a-token-github-takes\n    user: ada\n';
const [npm, gh] = [bounded(600, ['npm', 'login']), bounded(870, ['gh', 'auth', 'login', '--web'])];

export type On =
    | 'cut'
    | 'deaf'
    | 'dev'
    | 'guest'
    | 'half'
    | 'newer'
    | 'off'
    | 'quits'
    | 'seen'
    | 'stopped'
    | 'strays'
    | 'waits';

// value: what the engine says of a machine it asked nothing: a stopped one and one not made yet run nothing.
const unasked = new Mode({
    code: 'machine.unasked',
    repair: 'look',
    type: failed,
    when: 'it ran nothing',
});
// value: a program that says its words, then ends with that exit.
const ends = (words: string, exit: number) => async (say: (said: string) => void) => {
    say(words);
    return await Promise.resolve({ exit, output: '' });
};

// value: `seen`, an Ubuntu of the kit signed in to one provider of two; `dev`, held in memory, since no model says yet
// what a sign-in or a sign-out prints; `guest`, a machine Spwn runs; `off`, which does not answer;
// `waits`, whose code nobody uses; `strays`, sent elsewhere; `deaf`, sent elsewhere, which does not end its program; `stopped` and `half`, which the engine never asks.
export function machines(): Readonly<Record<On, Machine>> {
    const e = accounts();
    const signed = { 'a-token-github-takes': 'ada@example.com' };
    const dev = newMachine('dev', e);
    return {
        dev: dev
            .answer('ada@example.com\n', 0, 'gh', 'api', 'user', '--jq', '.login')
            .answer('', 0, 'gh', 'auth', 'logout')
            .answer('npm error code ENEEDAUTH\n', 1, 'npm', 'whoami', '--logs-max=0')
            .lasts(
                async (say) => {
                    say('Login at:\nhttps://www.npmjs.com/login?next=/login/cli/7f3a9c00\n');
                    dev.answer('ada\n', 0, 'npm', 'whoami', '--logs-max=0');
                    return await Promise.resolve({ exit: 0, output: '' });
                },
                ...npm,
            ),
        guest: newMachine('guest', e).hosted(),
        half: newMachine('half', e).unplug(unasked.because('half', resting('unmade').of('half'))),
        off: newMachine('off', e).unplug(),
        seen: newMachine('seen', e).on(grounded(ubuntu, { '.config/gh/hosts.yml': hosts }, signed)),
        stopped: newMachine('stopped', e).unplug(
            unasked.because('stopped', resting('stopped').of('stopped')),
        ),
        strays: newMachine('strays', e)
            .answer('npm error code ENEEDAUTH\n', 1, 'npm', 'whoami', '--logs-max=0')
            .answer('', 0, ...ending('/held'))
            .lasts(waiting(elsewhere), ...npm),
        deaf: newMachine('deaf', e)
            .answer('npm error code ENEEDAUTH\n', 1, 'npm', 'whoami', '--logs-max=0')
            .answer('', 1, ...ending('/held'))
            .lasts(waiting(elsewhere), ...npm),
        waits: newMachine('waits', e)
            .answer('', 4, 'gh', 'api', 'user', '--jq', '.login')
            .answer('', 0, ...ending('/held'))
            .lasts(waiting('start one /held\none-time code: 1A2B-3C4D\n'), ...gh),
        // value: a machine whose gh asks in words of a version to come.
        newer: newMachine('newer', e)
            .answer('', 4, 'gh', 'api', 'user', '--jq', '.login')
            .lasts(ends('start one /held\nType 1A2B-3C4D there\n', 124), ...gh),
        // value: a machine whose gh ends at a no said on the page of its service.
        quits: newMachine('quits', e)
            .answer('', 4, 'gh', 'api', 'user', '--jq', '.login')
            .lasts(ends('start one /held\none-time code: 1A2B-3C4D\n', 1), ...gh),
        // value: a guest in another start than the one its sign-in began in.
        cut: newMachine('cut', accounts())
            .hosted()
            .answer('', 4, 'gh', 'api', 'user', '--jq', '.login')
            .answer('start two\n', 0, ...starting)
            .lasts(ends('start one\n', 1), ...gh),
    };
}
