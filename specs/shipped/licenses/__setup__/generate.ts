import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { notices } from './notices.ts';
import { crates, others, packages, read, tree } from './parts.ts';
import type { Part } from './parts.ts';

const page = 'docs/concepts/licenses.md';

// value: the rows of the page for the crates, those of one license together, cut where a row grows too long to read.
function rows(parts: readonly Part[]): readonly string[] {
    const by = Map.groupBy(parts, ({ license }) => license);
    const sorted = [...by].toSorted(
        ([one, some], [other, more]) => more.length - some.length || one.localeCompare(other, 'en'),
    );
    return sorted.flatMap(([license, some]) => {
        const cut: string[] = [];
        for (const { name } of some) {
            const last = cut.at(-1);
            if (last === undefined || last.length + name.length > 290) {
                cut.push(`\`${name}\``);
            } else {
                cut[cut.length - 1] = `${last}, \`${name}\``;
            }
        }
        return cut.map((names) => `| ${license} | ${names} |`);
    });
}

const app = crates('app/desktop/native');
const door = crates('native/door');
const parts = [
    ...new Map(
        [...others(), ...packages(), ...door, ...app].map((one) => [one.name, one]),
    ).values(),
];
const bare = parts.filter(({ texts }) => texts.length === 0).map(({ name }) => name);
if (bare.length > 0) {
    throw new Error(`no text of the license of ${bare.join(', ')}`);
}

writeFileSync(join(tree, 'app/desktop/native/Credits.rtf'), notices(parts, read('LICENSE')));
const table = `${['| License | Crates |', '| --- | --- |', ...rows(app)].join('\n')}\n`;
const crated = /\| License +\| Crates[^\n]*\n(?:\|[^\n]*\n)+/u;
writeFileSync(
    join(tree, page),
    read(page).replace(crated, () => table),
);
