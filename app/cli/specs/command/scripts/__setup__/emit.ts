import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// value: the folder of the shells' completion templates, which the Go oracle embeds whole under these names, and the
// module written from them beside that folder, never in it, which the command line imports.
const terminal = fileURLToPath(
    new URL('../../../../infrastructure/outbound/terminal/', import.meta.url),
);
const folder = `${terminal}completion/`;
const shells = ['bash', 'fish', 'zsh'] as const;
export const generated = `${terminal}scripts.generated.ts`;

// value: the template of a shell, as its file holds it, byte for byte.
export function template(shell: (typeof shells)[number]): string {
    return readFileSync(`${folder}${shell}`, 'utf8');
}

// invariant: the module holds each template as one string constant named by its shell: its pieces between each `$`,
// written as JSON writes strings, joined by `$` again, so no string reads as a template placeholder while every byte of
// the file is the constant's; `make fix` then gives it the tree's format, which changes no value.
export function emit(): string {
    const constants = shells.map(
        (shell) =>
            `export const ${shell} = ${JSON.stringify(template(shell).split('$'))}.join('$');\n`,
    );
    return `// value: the template of each shell's completion, written by \`make generate\` from the files of completion/.\n${constants.join('')}`;
}
