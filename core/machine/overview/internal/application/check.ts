import type { Check } from '../../../../plugin/manifest.ts';
import { asExpected, check, needsALook, unknown } from '../../contract/rows.ts';
import type { Row } from '../../contract/rows.ts';
import type { Answered, Reading } from './reads/reading.ts';
import { readings } from './reads/registry.ts';

// value: a check as a machine is asked it: the words it runs, each a read, and how their answers are judged against
// the value a file expects.
export type Asked = Pick<Reading, 'accepts' | 'asks' | 'meets' | 'value'>;

// invariant: a check that names its read is read by the text each of its values prints, the first written whose text
// was printed, on whatever status the program ended: a tool that says `disabled` and fails still said it. It meets
// only the very value expected, and expects only a value it declares.
function declared(read: readonly string[], values: Readonly<Record<string, string>>): Asked {
    const named = Object.keys(values);
    return {
        accepts: (want) => (named.includes(want) ? '' : `one of ${named.join(', ')}`),
        asks: [read],
        meets: (have, want) => have === want,
        value: ([answer]) =>
            named.find((one) => (answer?.output ?? '').includes(values[one] ?? '\u0000')),
    };
}

// value: how a check a plugin declares is asked: by its own read, or by the read this build holds under its name;
// none for a check that names no read and that this build holds none for.
export function askedOf(given: Check): Asked | undefined {
    const { read, values } = given;
    return read === undefined || values === undefined
        ? readings.get(given.name)
        : declared(read, values);
}

// value: why a file may not expect a value of a check, empty when it may.
export function refusalOf(name: string, want: string, given: Check | undefined): string {
    if (given === undefined) {
        return `no plugin of the Library gives the check ${name}`;
    }
    const asked = askedOf(given);
    if (asked === undefined) {
        return `the check ${name} names no read, and this build holds none under that name`;
    }
    const write = asked.accepts(want);
    return write === '' ? '' : `the check ${name} never answers ${want}: write ${write}`;
}

// invariant: a check row is one of three: the value read is the one expected, it is another, or nothing was read. Only
// a check that needs a look carries the sentence that brings it back.
export function judge(given: Check, want: string, answers: readonly Answered[], at: Date): Row {
    const head = { item: given.name, kind: check, want };
    const asked = askedOf(given);
    const have = asked?.value(answers, at);
    if (asked === undefined || have === undefined) {
        const [first] = asked?.asks ?? [];
        return {
            ...head,
            state: unknown,
            why:
                first === undefined
                    ? 'this build holds no read for it'
                    : `\`${first.join(' ')}\` did not say it`,
        };
    }
    return asked.meets(have, want, at)
        ? { ...head, have, state: asExpected }
        : { ...head, fix: given.fix, have, state: needsALook };
}
