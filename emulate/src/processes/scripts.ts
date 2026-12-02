import type { Modelled, Running } from './programs.ts';

type Step = (running: Running) => Promise<number | undefined>;

// value: one line a laid script may hold, the way it is written, and what it does when the script reaches it: a
// number ends the script with that code.
type Form = readonly [RegExp, (found: RegExpExecArray) => Step];

const decoder = new TextDecoder();

// value: `while IFS= read -r line || [ -n "$line" ]; do printf '%s' "$line"; done`: every line of the input said
// without its end, the last one too when no end closes it.
async function readLines(running: Running): Promise<undefined> {
    let held = '';
    for (let chunk = await running.read(); chunk !== undefined; chunk = await running.read()) {
        const lines = (held + decoder.decode(chunk, { stream: true })).split('\n');
        held = lines.pop() ?? '';
        if (lines.length > 0) {
            await running.say(lines.join(''));
        }
    }
    held += decoder.decode();
    if (held !== '') {
        await running.say(held);
    }
    return undefined;
}

// value: `while :; do printf '<text>'; done`: the text said again and again, until the program is ended.
async function flood(running: Running, text: string): Promise<never> {
    for (;;) {
        await running.say(text);
    }
}

// value: the lines a kernel case proves a laid script may hold, each whole, its newline included.
const forms: readonly Form[] = [
    [
        /printf '%s' '(?<text>[^']*)' >&2\n/uy,
        (found) => async (running) => {
            await running.complain(found.groups?.text ?? '');
            return undefined;
        },
    ],
    [
        /printf '%s' '(?<text>[^']*)'\n/uy,
        (found) => async (running) => {
            await running.say(found.groups?.text ?? '');
            return undefined;
        },
    ],
    [
        /printf '%s' "\$\{(?<name>[A-Za-z_]\w*)-unset\}"\n/uy,
        (found) => async (running) => {
            const name = found.groups?.name ?? '';
            await running.say(Object.hasOwn(running.environment, name) ? (running.environment[name] ?? '') : 'unset');
            return undefined;
        },
    ],
    [
        /while IFS= read -r line \|\| \[ -n "\$line" \]; do printf '%s' "\$line"; done\n/uy,
        () => readLines,
    ],
    [
        /while :; do printf '(?<text>[^'%\\]+)'; done\n/uy,
        (found) => async (running) => await flood(running, found.groups?.text ?? ''),
    ],
    [/kill -INT \$\$\n/uy, () => async (running) => await running.raise('SIGINT')],
    [/exit (?<code>\d{1,3})\n/uy, (found) => async () => await Promise.resolve(Number(found.groups?.code))],
];

const shebang = '#!/bin/sh\n';

function stepAt(text: string, at: number): readonly [Step, number] | undefined {
    for (const [pattern, step] of forms) {
        pattern.lastIndex = at;
        const found = pattern.exec(text);
        if (found !== null) {
            return [step(found), pattern.lastIndex];
        }
    }
    return undefined;
}

// invariant: a laid file runs as a script only when its text is `#!/bin/sh` then lines of the forms a kernel case
// proves, each whole; any other text is no script the machine models.
export function scripted(bytes: readonly number[]): Modelled | undefined {
    const text = decoder.decode(Uint8Array.from(bytes));
    if (!text.startsWith(shebang)) {
        return undefined;
    }
    const steps: Step[] = [];
    for (let at = shebang.length; at < text.length; ) {
        const next = stepAt(text, at);
        if (next === undefined) {
            return undefined;
        }
        steps.push(next[0]);
        at = next[1];
    }
    return async (running) => {
        for (const step of steps) {
            const code = await step(running);
            if (code !== undefined) {
                return code;
            }
        }
        return 0;
    };
}
