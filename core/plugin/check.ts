import { effect, label, map, object, optional, required, rule } from '../kernel/schema/schema.ts';
import type { Type } from '../kernel/schema/schema.ts';
import { filled, name, some } from './words.ts';

// value: a state of a machine a plugin reads and never sets: the name a Machinefile expects it by under `checks:`, the
// words the machine runs to read it, one program and never a shell, each value it answers with the text the read
// prints when it holds, and the sentence that says how a person brings it back. One that names no read is read by the
// read this build holds under its name, which no file replaces. `sign-in` names the service a person signs in to when the
// check reads `signed-out`, by its key among the sign-ins, never by a command.
export type Check = {
    readonly name: string;
    readonly summary: string;
    readonly read?: readonly string[];
    readonly values?: Readonly<Record<string, string>>;
    readonly fix: string;
    readonly 'sign-in'?: string;
};

// invariant: the first word of a check's `read` is the tool it reads by. A shell, an interpreter, and a program whose
// work is to run another (as root, as another account, under another environment, for each line it is fed) are each
// refused by their name, at any path and any version, since what they run is any words at all. The list names what
// is refused and proves nothing of the rest: whose `read` runs at all is the reader's rule, not this one's.
const runsOthers =
    /^(?:(?:ba|z|da|k|c|tc|fi|a)?sh|sudo|doas|su|env|exec|eval|command|nohup|nice|time|timeout|xargs|busybox|osascript|(?:python|pypy|perl|ruby|node|nodejs|bun|bunx|npx|deno|php|lua|tclsh|awk|gawk)[0-9.]*)$/u;

export const check: Type<Check> = object(
    'a check',
    'A state of a machine the plugin reads and never sets, which a Machinefile expects a value of under `checks:`.',
    {
        name: required(name, 'The name a Machinefile expects it by.', label),
        summary: required(filled, 'One sentence, which says what is read.', label),
        read: optional(
            some,
            'The words the machine runs to read it, as the user: one program and its arguments, never a shell, an interpreter or a program that runs another. Only a plugin of the store Spwn carries names them, and none for a check this build reads by its name.',
            effect,
        ),
        values: optional(
            map(filled, filled),
            'Each value it answers, with the text the read prints when that value holds; the first written whose text is printed is the value read.',
            effect,
        ),
        fix: required(
            filled,
            'One sentence, which says how a person brings it back. In a check that names its `read`, `<machine>` becomes the name of the machine, and `<@spwn/name and what needs it>` that plugin with each installed one that needs it.',
            label,
        ),
        'sign-in': optional(
            name,
            'The service a person signs in to when it reads `signed-out`, by the name the list of accounts gives it, never a command. The check answers `signed-in` and `signed-out`.',
            label,
        ),
    },
    rule('sign-in-is-read', 'sign-in', (given) =>
        given['sign-in'] === undefined ||
        ['signed-in', 'signed-out'].every((value) => value in (given.values ?? {}))
            ? ''
            : 'a check that names its `sign-in` reads the values `signed-in` and `signed-out`: the sign-in is offered on the second alone',
    ),
    rule('read-with-values', 'read', (given) =>
        (given.read === undefined) === (given.values === undefined)
            ? ''
            : 'a check names its `read` and its `values` together: the words it runs, and the text each value is read by',
    ),
    rule('read-is-a-program', 'read', (given) => {
        const [first = ''] = given.read ?? [];
        const program = first.slice(first.lastIndexOf('/') + 1);
        return runsOthers.test(program)
            ? `a check's \`read\` begins with the program it reads by, never \`${program}\`: a shell, an interpreter or a program that runs another, as root or not, runs any words, and a read runs one tool as the user`
            : '';
    }),
);
