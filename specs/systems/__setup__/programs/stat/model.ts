import { clean, compare, said, unproven } from '../../program.ts';
import type { Model, Respond, State } from '../../program.ts';

function where(state: State, named: string): string {
    return named.startsWith('/') ? clean(named) : clean(`${state.home}/${named}`);
}

function missing(named: string): ReturnType<typeof said> {
    return said({ exit: 1, stderr: `stat: cannot statx '${named}': No such file or directory\n` });
}

const mode: Respond = (state, words) => {
    const named = words.path ?? '';
    const at = where(state, named);
    return [
        state.exists(at)
            ? said({ stdout: `${(state.mode(at) & 0o777).toString(8)}\n` })
            : missing(named),
        state,
    ];
};

const owned: Respond = (state, words) => {
    const named = words.path ?? '';
    const at = where(state, named);
    if (!state.exists(at)) {
        return [missing(named), state];
    }
    const [account, other] = state.owner(at).account();
    return [
        other ? said({ stdout: `${account}:${(state.mode(at) & 0o777).toString(8)}\n` }) : unproven,
        state,
    ];
};

function observe(state: State): string[] {
    const named = [
        ...new Set([...Object.keys(state.modes), ...Object.keys(state.owners)]),
    ].toSorted(compare);
    return named.map(
        (at) => `${at} ${state.owner(at).toString()}:${(state.mode(at) & 0o777).toString(8)}`,
    );
}

// value: GNU `stat -c`, as far as a case has said what it answers: the mode of a path, in octal, and the owner beside
// it for a path whose owner the state names. A path is named from the working directory, which is the home, or from
// the root. The owner of a path the machine's user holds is named after the account a guest was made by, so no case
// says it. What it reads of a machine is the owner and the mode of every path the state names one of.
export function model(): Model {
    return {
        claims: [
            { answer: mode, shape: '-c %a <path>' },
            { answer: owned, shape: '-c %U:%a <path>' },
        ],
        observe,
        program: 'stat',
    };
}
