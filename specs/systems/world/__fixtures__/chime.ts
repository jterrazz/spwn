import type { Model } from '../../program/program.ts';

// value: a program no system has, as a proof makes one up: `chime <word>` prints every word it was given, its own last.
export const models: readonly Model[] = [
    {
        claims: [
            {
                answer: (state, said) => {
                    const next = state.clone();
                    const at = `${state.home}/.chimed`;
                    next.files[at] = `${next.files[at] ?? ''}${said['word'] ?? ''}\n`;
                    return [{ exit: 0, stderr: '', stdout: next.files[at] ?? '', unproven: false }, next];
                },
                shape: '<word>',
            },
        ],
        program: 'chime',
    },
];
