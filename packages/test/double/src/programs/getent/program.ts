import { defineModel } from '../../define.ts';
import { refused, said } from '../../program.ts';
import type { Respond } from '../../program.ts';

const account: Respond = (state, words) => {
    const user = state.users.find((each) => each.name === words.name);
    if (user === undefined) {
        return [refused, state];
    }
    return [
        said({
            stdout: `${user.name}:x:${user.uid}:${user.uid}:${user.name}:${user.home}:${user.shell}\n`,
        }),
        state,
    ];
};

export const program = defineModel({
    scenarios: [{ respond: account, shape: 'passwd <name>' }],
    description:
        "`getent passwd`, as far as a case has said what it answers: the line of an account the state knows, its group the number of the account and its comment its name, as root's are. The machine's own user is named after the account a guest was made by, and an account that is not there prints nothing and exits 2, which no case can say, so both are refused. It reads nothing of a machine.",
    program: 'getent',
});
