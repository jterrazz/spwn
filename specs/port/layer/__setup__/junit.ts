import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export function lay(root: string, files: Readonly<Record<string, string>>): void {
    for (const [path, text] of Object.entries(files)) {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(join(root, path), text);
    }
}

export type Ran = {
    readonly assertions: number;
    readonly file: string;
    readonly name: string;
    readonly outcome?: 'failure' | 'skipped';
};

// value: the JUnit report of a `bun test` run as bun writes it: one case each, with its assertions, and a child when it
// failed or was skipped (a todo is skipped).
export function junit(ran: readonly Ran[]): string {
    const cases = ran.map((one) => {
        const open = `<testcase name="${one.name}" classname="" time="0" file="${one.file}" line="1" assertions="${String(one.assertions)}"`;
        return one.outcome === undefined
            ? `${open} />`
            : `${open}><${one.outcome} message="x" /></testcase>`;
    });
    return `<?xml version="1.0"?>\n<testsuites name="bun test">\n${cases.join('\n')}\n</testsuites>\n`;
}
