import { known } from '../../../../kernel/secret/value.ts';
import type { Value } from '../../../../kernel/secret/value.ts';
import type { Step } from '../../../../kernel/step/step.ts';

// invariant: a text that goes into a file or that a shell runs is handed on the step's input, never as a word: other
// programs of the machine read the words of a command, and a guest's agent keeps them. It is no secret here: a person
// is shown it whole, in the words of the step or on the plugin's page.

// value: the line that ends a text handed on an input, by which the shell that reads it knows it came whole.
const end = 'spwn-end';

// value: the input of a step that writes a text: the lines given, then the text as it is.
export function fed(lines: readonly string[], text: string): Value {
    return known(new TextEncoder().encode([...lines, text].join('\n')));
}

// value: the same, ended by the line that says it came whole, for a shell that reads it by `heard`.
export function whole(lines: readonly string[], text: string): Value {
    return fed(lines, `${text}\n${end}`);
}

// invariant: a text cut on its way is never written nor run in part: `heard` holds what is left of the input once it
// ended by its last line, and stops the step otherwise.
export const heard = `heard() { heard=$(cat); case $heard in *${end}) heard=\${heard%?${end}} ;; *) echo 'spwn: what this step is handed did not come whole, so nothing is changed' >&2; exit 1 ;; esac; }`;

// invariant: a script is read whole from the input, then run by the very shell its plugin names, as `-c` runs its words:
// the same `$0`, no argument, and the end of an input where it reads its own. It is written in no file. The script keeps
// the person's PATH, so the `cat` that reads it is named whole: the system's, never one they put before it.
const running = [
    'set -- "$(/bin/cat)"',
    `case $1 in *${end}) ;; *) echo 'spwn: the script did not come whole, so it did not run' >&2; exit 125 ;; esac`,
    `eval "set --; \${1%?${end}}"`,
].join('\n');

export function runsScript(shell: string): readonly string[] {
    return [shell, '-c', running];
}

// value: the script a step runs, as its input holds it.
export function scriptOf(step: Step): string {
    const input = new TextDecoder().decode(step.input()?.reveal());
    return input.endsWith(`\n${end}`) ? input.slice(0, -end.length - 1) : input;
}

// value: every word a step says to a machine, those of its input after the others.
export function spokenBy(step: Step): readonly string[] {
    const input = step.input()?.reveal();
    return input === undefined ? step.run() : [...step.run(), new TextDecoder().decode(input)];
}
