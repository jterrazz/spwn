import type { LibraryEntry } from './model.ts';
import type { Part, Plan } from './plan.ts';
import type { Consequence } from './viewed.ts';

const capital = (word: string): string => `${word.charAt(0).toUpperCase()}${word.slice(1)}`;

// value: the engine's word for a version its manager picks, said as it is: no newer one is promised.
const CHOSEN = 'chosen at install';

// value: a plugin by its title in the Library. A program with none keeps its own spelling.
function nameOf(plugin: string, library: readonly LibraryEntry[]): string {
    const short = plugin.replace('@spwn/', '');
    const title = library.find(
        ({ kind, name }) => kind === 'plugin' && name.replace('@spwn/', '') === short,
    )?.title;
    return title ?? (short.includes('-') ? capital(short.replaceAll('-', ' ')) : short);
}

function lineOf(
    { plugin, root, says, script, version }: Part,
    library: readonly LibraryEntry[],
): Consequence {
    const name = plugin === undefined ? undefined : nameOf(plugin, library);
    const at =
        version === CHOSEN ? `, version ${CHOSEN}` : version === undefined ? '' : ` ${version}`;
    const text =
        name === undefined
            ? capital(says)
            : `Install ${name}${at}${script === true ? ' with its own install script' : ''}`;
    return root === true ? { note: 'needs administrator rights', text, tone: 'warn' } : { text };
}

// value: a plan in plain words, one line per thing it does: what it installs, which part runs a script of its own and
// value: which needs administrator rights. None when the source only serves the engine's sentences.
// invariant: several steps for one plugin are one line only when they read the same. Nothing the plan holds is dropped.
export function plainly(
    { holds, steps }: Plan,
    library: readonly LibraryEntry[],
): readonly Consequence[] | undefined {
    if (holds === undefined || holds.parts.length < steps.length) {
        return;
    }
    const lines = holds.parts.map((part) => lineOf(part, library));
    return lines.filter(
        (one, at) =>
            lines.findIndex(({ text, tone }) => text === one.text && tone === one.tone) === at,
    );
}
