import { defineModel } from '../../define.ts';
import { clean, compare, octal, refused, said } from '../../program.ts';
import type { Condition, Respond } from '../../program.ts';

function where(state: Condition, named: string): string {
    return named.startsWith('/') ? clean(named) : clean(`${state.home}/${named}`);
}

function missing(named: string): ReturnType<typeof said> {
    return said({ exit: 1, stderr: `stat: cannot statx '${named}': No such file or directory\n` });
}

const mode: Respond = (state, words) => {
    const named = words.path ?? '';
    const at = where(state, named);
    return [
        state.exists(at) ? said({ stdout: `${octal(state.mode(at))}\n` }) : missing(named),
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
    return [other ? said({ stdout: `${account}:${octal(state.mode(at))}\n` }) : refused, state];
};

function observe(state: Condition): string[] {
    const named = [
        ...new Set([...Object.keys(state.modes), ...Object.keys(state.owners)]),
    ].toSorted(compare);
    return named.map((at) => `${at} ${state.owner(at).toString()}:${octal(state.mode(at))}`);
}

export const program = defineModel({
    scenarios: [
        { respond: mode, shape: '-c %a <path>' },
        { respond: owned, shape: '-c %U:%a <path>' },
    ],
    description:
        'GNU `stat -c`, the mode of a path in octal, and its owner beside it when the state names one; it reads the owner and the mode of every path the state names one of.',
    observe,
    program: 'stat',
});
