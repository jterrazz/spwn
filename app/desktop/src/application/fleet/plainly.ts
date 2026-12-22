import type { Part, Plan } from './plan.ts';
import type { Consequence } from './viewed.ts';

const capital = (word: string): string => `${word.charAt(0).toUpperCase()}${word.slice(1)}`;

function lineOf({ plugin, root, says, script, version }: Part): Consequence {
    const name = plugin?.replace('@spwn/', '');
    const does =
        name === undefined
            ? capital(says)
            : `Install ${[name, version].filter(Boolean).join(' ')}${script === true ? ' with its own install script' : ''}`;
    return root === true
        ? { text: `${does} · needs administrator rights`, tone: 'warn' }
        : { text: does };
}

// value: a plan in plain words, one line per thing it does: what it installs, which part runs a script of its own and
// value: which needs administrator rights. None when the source only serves the engine's sentences.
// invariant: several steps for one plugin are one line only when they read the same. Nothing the plan holds is dropped.
export function plainly({ holds, steps }: Plan): readonly Consequence[] | undefined {
    if (holds === undefined || holds.parts.length < steps.length) {
        return;
    }
    const lines = holds.parts.map((part) => lineOf(part));
    return lines.filter((one, at) => lines.findIndex(({ text }) => text === one.text) === at);
}
