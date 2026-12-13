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

// value: the widest line the tree's formatter writes.
const width = 100;

// invariant: a piece written as the formatter writes a string: escaped as JSON escapes it, in single quotes unless it
// holds more single quotes than double ones, each quote that closes the string escaped, so the string says the piece
// byte for byte.
function written(piece: string): string {
    const escaped = JSON.stringify(piece).slice(1, -1);
    const singles = piece.split("'").length;
    const doubles = piece.split('"').length;
    return singles > doubles
        ? `"${escaped}"`
        : `'${escaped.replaceAll(String.raw`\"`, '"').replaceAll("'", String.raw`\'`)}'`;
}

// invariant: the module holds each template as one string constant named by its shell: its pieces between each `$`,
// joined by `$` again, so no string reads as a template placeholder while every byte of the file is the constant's;
// each is written as the tree's formatter writes it, on one line where it fits the width, else a piece a line, so
// `make generate` leaves a module `make fix` changes nothing of.
export function emit(): string {
    const constants = shells.map((shell) => {
        const pieces = template(shell).split('$').map(written);
        const line = `export const ${shell} = [${pieces.join(', ')}].join('$');`;
        return line.length <= width
            ? `${line}\n`
            : `export const ${shell} = [\n${pieces.map((one) => `    ${one},\n`).join('')}].join('$');\n`;
    });
    return `// value: the template of each shell's completion, written by \`make generate\` from the files of completion/.\n${constants.join('')}`;
}
