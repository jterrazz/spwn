import type { Fields } from '../fields.ts';
import type { Tree } from '../tree.ts';

const statuses = ['outline', 'living'];

const languages = ['go', 'typescript', 'swift', 'rust', 'shell', 'markdown'];

// value: the one way a unit says its home was a choice the owner has not confirmed.
const chair = 'chair, to confirm';

export const rings = ['vocabulary', 'machinery'];

// value: what a README owes after its opening: what it owns and never does, the contract of an outline, or nothing.
export type Form = 'bare' | 'bordered' | 'outlined';

// value: the README a unit owes: its folder, its title, its purpose, and what it says after them.
export type Owed = {
    readonly dir: string;
    readonly owes: Form;
    readonly purpose: string;
    readonly title: string;
};

export function formOf(status: string, living: Form): Form {
    return status === 'outline' ? 'outlined' : living;
}

const contract = /^\n## Contract\n\n- Owns: [^\n]+\n- Imports: [^\n]+\n- Imported by: [^\n]+\n/u;

export function list(words: readonly string[]): string {
    return `[${words.join(' ')}]`;
}

export function base(path: string): string {
    return path.slice(path.lastIndexOf('/') + 1);
}

export function fieldsOfList(value: unknown): readonly Fields[] {
    return Array.isArray(value)
        ? value.flatMap((item: unknown) =>
              typeof item === 'object' && item !== null && !Array.isArray(item)
                  ? [{ ...item }]
                  : [],
          )
        : [];
}

// value: what is wrong with a declaration every unit makes: its status, and who placed it.
export function declared(file: string, status: string, decidedBy: string): readonly string[] {
    const said: string[] = [];
    if (!statuses.includes(status)) {
        said.push(`${file}: status "${status}" is not one of ${list(statuses)}`);
    }
    if (decidedBy !== '' && decidedBy !== chair) {
        said.push(
            `${file}: decided-by "${decidedBy}": a home the owner has not confirmed is said \`${chair}\``,
        );
    }
    return said;
}

export function spoken(file: string, language: string): readonly string[] {
    return languages.includes(language)
        ? []
        : [`${file}: language "${language}" is not one of ${list(languages)}`];
}

function oneSentence(purpose: string): boolean {
    const end = purpose.endsWith('.') ? purpose.slice(0, -1) : purpose;
    return purpose !== '' && end !== purpose && !/[\n?!]/u.test(end) && !end.includes('. ');
}

function owing(dir: string, rest: string, owes: Form): readonly string[] {
    if (
        owes === 'bordered' &&
        (!rest.includes('\n## Owns\n\n- ') || !rest.includes('\n## Never\n\n- '))
    ) {
        return [
            `${dir}/README.md: does not say what it owns and what it never does, under \`## Owns\` and \`## Never\``,
        ];
    }
    if (owes === 'outlined' && !contract.test(rest)) {
        return [
            `${dir}/README.md: an outline says its contract in three lines, under \`## Contract\`: \`- Owns:\`, \`- Imports:\`, \`- Imported by:\``,
        ];
    }
    return [];
}

// invariant: a README opens with its title and its purpose. A zone and a living unit then say what they own and what
// they never do; an outline says its contract in three lines: what it owns, what it imports, what imports it.
export function readme(tree: Tree, owed: Owed): readonly string[] {
    const said = oneSentence(owed.purpose) ? [] : [`${owed.dir}: its purpose is not one sentence`];
    const raw = tree.files.read(`${owed.dir}/README.md`) ?? '';
    const opening = `# ${owed.title}\n\n${owed.purpose}\n`;
    if (!raw.startsWith(opening)) {
        return [
            ...said,
            `${owed.dir}/README.md: does not open with its title and its purpose, word for word`,
        ];
    }
    return [...said, ...owing(owed.dir, raw.slice(opening.length), owed.owes)];
}
