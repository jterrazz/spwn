import { defineModel } from '../../define.ts';
import { refused, said } from '../../program.ts';
import type { Respond } from '../../program.ts';

function counted(word: string | undefined): boolean {
    return /^[+-]?\d+$/u.test(word ?? '') && Number(word) >= 1;
}

const held: Respond = (state, words) => [counted(words.seconds) ? said({}) : refused, state];

const watching: Respond = (state, words, stdin) =>
    counted(words.process) ? held(state, words, stdin) : [refused, state];

export const program = defineModel({
    scenarios: [
        { respond: held, shape: '-i -t <seconds>' },
        { respond: watching, shape: '-i -w <process> -t <seconds>' },
    ],
    description:
        '`caffeinate -i -t`, on the Mac alone: the Mac kept from sleeping when idle for that many seconds, which the real program holds while it runs and lets go when it exits; with `-w`, it exits too once the process of that number has ended, however it ended, so a hold never outlives the process it watches. It prints nothing. A term or a process that is no whole number above zero is refused. It reads nothing of a machine.',
    program: 'caffeinate',
});
