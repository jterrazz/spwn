import { said, unproven } from '../../program.ts';
import type { Model, Respond } from '../../program.ts';

function counted(word: string | undefined): boolean {
    return /^[+-]?\d+$/u.test(word ?? '') && Number(word) >= 1;
}

const held: Respond = (state, words) => [counted(words.seconds) ? said({}) : unproven, state];

const watching: Respond = (state, words, stdin) =>
    counted(words.process) ? held(state, words, stdin) : [unproven, state];

// value: `caffeinate -i -t`, on the Mac alone: the Mac kept from sleeping when idle for that many seconds, which the
// real program holds while it runs and lets go when it exits; with `-w`, it exits too once the process of that number
// has ended, however it ended, so a hold never outlives the process it watches. It prints nothing. A term or a process
// that is no whole number above zero is unproven. It reads nothing of a machine.

export function model(): Model {
    return {
        claims: [
            { answer: held, shape: '-i -t <seconds>' },
            { answer: watching, shape: '-i -w <process> -t <seconds>' },
        ],
        program: 'caffeinate',
    };
}
