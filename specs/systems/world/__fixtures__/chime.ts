import type { Model } from '../../__setup__/program.ts';

// value: a program no system has, as a proof makes one up: `chime <word>` prints every word given it, its own last.

export const models: readonly Model[] = [
    {
        claims: [
            {
                answer: (state, given) => {
                    const next = state.clone();
                    const at = `${state.home}/.chimed`;
                    next.files[at] = `${next.files[at] ?? ''}${given['word'] ?? ''}\n`;
                    return [{ exit: 0, stderr: '', stdout: next.files[at] ?? '', unproven: false }, next];
                },
                shape: '<word>',
            },
        ],
        program: 'chime',
    },
];
