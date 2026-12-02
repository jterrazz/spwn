import { defineModel } from '../../define.ts';
import { said, unproven } from '../../program.ts';

// value: the login window's file of the Mac.

const loginWindow = '/Library/Preferences/com.apple.loginwindow';

export const program = defineModel({
    claims: [
        {
            respond: (state) => [
                state.loginUser === '' ? unproven : said({ stdout: `${state.loginUser}\n` }),
                state,
            ],
            shape: `read ${loginWindow} autoLoginUser`,
        },
    ],
    description:
        '`defaults read` of the login window, as far as a case has said what it answers: the account the Mac logs in at its start, on a line of its own. A Mac that logs no account in is unproven: macOS says so with the moment and the process it printed from, which no case can hold. What it reads of a machine is that account.',
    observe: (state) => [`autoLoginUser=${state.loginUser}`],
    program: 'defaults',
});
