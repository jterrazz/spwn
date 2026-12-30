import type { Output } from '../gateway/output.ts';
import type { Composed } from './composed.ts';
import { asksHelp, flagged, given } from './options.ts';

type Attendance = Pick<Composed, 'drawn' | 'inputs' | 'named' | 'questions' | 'seat'>;

// value: the switch of a call that opens something on the screen for the person who is there.
const there = 'attended';

function says(word: string): boolean {
    return word === `--${there}` || word.startsWith(`--${there}=`);
}

// value: whether the words reach a call that takes the switch. A call refused for want of it asks for it by its own
// question, as a sign-in does.
function takes(ports: Attendance, args: readonly string[]): boolean {
    const { inputs, named, questions = [] } = ports;
    const [call, found] = named?.(args) ?? ['', false];
    return (
        found &&
        !asksHelp(args) &&
        !questions.some((one) => one.call === call && one.input === there) &&
        inputs?.(call).some((one) => one.name === there) === true
    );
}

// invariant: the command line alone says that a person is there: one at this terminal, reading words, who gives no word
// ahead of the question it is for. For a program that reads the answer, a script, a word given ahead or a plan, the
// switch is not said, so nothing opens on the screen. Words that say it where nobody is are refused before the engine is
// asked: none is answered then.
export function attending(
    ports: Attendance,
    out: Output,
    args: readonly string[],
): readonly string[] | undefined {
    if (!takes(ports, args)) {
        return args;
    }
    const [flags, words] = flagged(args);
    const person = out === ports.drawn && ports.seat?.here() === true;
    if (!person && flags.some(says)) {
        return undefined;
    }
    const own = flags.filter((word) => !says(word));
    const ahead = ['confirm', 'plan', 'yes'].some((name) => given(own, name));
    return person && !ahead ? [...own, `--${there}`, ...words] : [...own, ...words];
}
