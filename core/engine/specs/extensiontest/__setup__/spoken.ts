import type { Ran } from '../../../../extension/machine.ts';
import type { Value } from '../../../../kernel/secret/value.ts';

// value: the words a machine is told once `env` has read its own: the program and its arguments, and whether the
// messages it prints were asked in English whatever the language of the machine.
export type Spoken = { readonly argv: readonly string[]; readonly english: boolean };

const locales: readonly (readonly string[])[] = [
    ['/usr/bin/env', 'LC_ALL=C'],
    ['/usr/bin/env', 'LANGUAGE=C'],
];

// value: the programs Spwn names by their whole path, each of which a machine of the proofs knows by its name.
const whole = new Set([
    '/usr/bin/apt-cache',
    '/usr/bin/apt-get',
    '/usr/bin/apt-mark',
    '/usr/bin/curl',
    '/usr/bin/dpkg-query',
    '/usr/bin/env',
]);

function byName([program = '', ...args]: readonly string[]): readonly string[] {
    return [whole.has(program) ? program.slice('/usr/bin/'.length) : program, ...args];
}

export function spoken(argv: readonly string[]): Spoken {
    const locale = locales.find((words) => words.every((word, at) => argv[at] === word));
    return locale === undefined
        ? { argv: byName(argv), english: false }
        : { argv: byName(argv.slice(locale.length)), english: true };
}

// value: the words of a run a proof stands in the way of, as `run` is handed them after the context.
export function wordsOf(args: readonly [unknown, ...(readonly string[])]): readonly string[] {
    const [, ...words] = args;
    return spoken(words).argv;
}

// value: what dpkg and stat print on a machine in French: the words of an unpack, and the comma of a decimal.
export function translated(ran: Ran): Ran {
    const output = ran.output
        .replaceAll(/^Unpacking (?<pkg>\S+)/gmu, 'Dépaquetage de $<pkg>')
        .replaceAll(/^(?<id>\d+:\d+)\.(?<rest>\d{9})$/gmu, '$<id>,$<rest>');
    return { ...ran, output };
}

// value: the words of a run as they are written down: a script the shell reads from its input stands after `-c`, as
// the shell runs it; any other input after `<`, one line without its end, a text of several as it is.
export function writtenDown(words: readonly string[], input: undefined | Value): readonly string[] {
    if (input === undefined) {
        return words;
    }
    const text = new TextDecoder().decode(input.reveal());
    const at = words.indexOf('-c') + 1;
    if (at > 0 && words[at]?.startsWith('set -- "$(/bin/cat)"') === true) {
        return [...words.slice(0, at), text.replace(/(?:^|\n)spwn-end$/u, '')];
    }
    return [...words, '<', text.trim().includes('\n') ? text : text.trim()];
}
