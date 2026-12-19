import { said } from '../../../../double/src/program.ts';
import type { Double } from '../../../../double/src/program.ts';

// value: a program no system has, as a proof makes one up: `chime hear` prints what it is handed on its input, and
// `chime <word>` prints every word given it, its own last.

export const doubles: readonly Double[] = [
    {
        scenarios: [
            { respond: (state, _words, stdin) => [said({ stdout: stdin }), state], shape: 'hear' },
            {
                respond: (state, given) => {
                    const next = state.clone();
                    const at = `${state.home}/.chimed`;
                    next.files[at] = `${next.files[at] ?? ''}${given.word ?? ''}\n`;
                    return [said({ stdout: next.files[at] ?? '' }), next];
                },
                shape: '<word>',
            },
        ],
        program: 'chime',
    },
];
