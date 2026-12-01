import { said, unproven } from '../../program.ts';
import type { Model } from '../../program.ts';

// value: the login window's file of the Mac.

const loginWindow = '/Library/Preferences/com.apple.loginwindow';

// value: `defaults read` of the login window, as far as a case has said what it answers: the account the Mac logs in
// at its start, on a line of its own. A Mac that logs no account in is unproven: macOS says so with the moment and the
// process it printed from, which no case can hold. What it reads of a machine is that account.

export function model(): Model {
    return {
        claims: [
            {
                answer: (state) => [
                    state.loginUser === '' ? unproven : said({ stdout: `${state.loginUser}\n` }),
                    state,
                ],
                shape: `read ${loginWindow} autoLoginUser`,
            },
        ],
        observe: (state) => [`autoLoginUser=${state.loginUser}`],
        program: 'defaults',
    };
}
