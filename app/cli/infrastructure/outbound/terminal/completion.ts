import type { Shells, Typed } from '../../../application/gateway/terminal.ts';

type Offer = { readonly offered: string; readonly typed: string };

function spaces(said: string): number {
    return said.split(' ').length - 1;
}

// value: the keys of a table, the most words first, so a shell that takes the first case that matches takes the
// longest command typed.
function deepest(keys: Iterable<string>): readonly string[] {
    return [...keys].toSorted(
        (a, b) => spaces(b) - spaces(a) || b.length - a.length || (a < b ? -1 : a > b ? 1 : 0),
    );
}

// value: the block of a template between `{{- range .<list>}}` and its `{{- end}}`, written once per offer; a `{{-`
// takes away the blank before it, as Go's templates do.
function ranged(
    template: string,
    list: string,
    offers: readonly Offer[],
    each: (line: string, offer: Offer) => string,
): string {
    const open = `{{- range .${list}}}`;
    const start = template.indexOf(open);
    const end = template.indexOf('{{- end}}', start);
    if (start === -1 || end === -1) {
        return template;
    }
    const body = template.slice(start + open.length, end).replace(/\s+$/u, '');
    const before = template.slice(0, start).replace(/\s+$/u, '');
    const after = template.slice(end + '{{- end}}'.length);
    return `${before}${offers.map((offer) => each(body, offer)).join('')}${after}`;
}

// value: what Tab offers in every shell, written from the commands a person may type: the program and the function
// its script names, each command's words with the next words and the flags it takes, then the next words after each
// beginning that names no command, the empty one first of all. Each shell's script is the template of its file.
export class Completion implements Shells {
    readonly commands: readonly Typed[];
    readonly program: string;
    readonly scripts: Readonly<Record<string, string>>;

    constructor(completion: {
        readonly commands: readonly Typed[];
        readonly program: string;
        readonly scripts: Readonly<Record<string, string>>;
    }) {
        this.commands = completion.commands;
        this.program = completion.program;
        this.scripts = completion.scripts;
    }

    // invariant: a shell with no template is no script; the script of one is the same table of offers in its words, so
    // every shell completes the same commands.
    script(shell: string): string | undefined {
        const template = Object.hasOwn(this.scripts, shell) ? this.scripts[shell] : undefined;
        if (template === undefined) {
            return undefined;
        }
        const next = new Map<string, string[]>();
        const flags = new Map<string, readonly string[]>();
        for (const command of this.commands) {
            const words = command.words.split(' ').filter((word) => word !== '');
            for (const [at, word] of words.entries()) {
                const before = words.slice(0, at).join(' ');
                const offered = next.get(before) ?? [];
                if (!offered.includes(word)) {
                    offered.push(word);
                }
                next.set(before, offered);
            }
            flags.set(command.words, command.flags);
        }
        const commandOffers = deepest(flags.keys()).map((typed) => ({
            offered: [...(next.get(typed) ?? []), ...(flags.get(typed) ?? [])].join(' '),
            typed,
        }));
        const nounOffers = deepest(next.keys())
            .filter((before) => !flags.has(before))
            .map((typed) => ({ offered: (next.get(typed) ?? []).join(' '), typed }));
        const fn = `_${this.program.replaceAll('-', '_').replaceAll('.', '_')}`;
        const filled = (line: string, offer: Offer): string =>
            line
                .replaceAll('{{.Typed}}', offer.typed)
                .replaceAll('{{.Offered}}', offer.offered)
                .replaceAll('{{$.Program}}', this.program)
                .replaceAll('{{$.Function}}', fn);
        const written = ranged(
            ranged(template, 'Commands', commandOffers, filled),
            'Nouns',
            nounOffers,
            filled,
        );
        return written.replaceAll('{{.Program}}', this.program).replaceAll('{{.Function}}', fn);
    }
}
