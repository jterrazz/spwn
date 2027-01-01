import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { notices } from './notices.ts';
import { bare as label, optional } from './packages.ts';
import { crates, inside, locked, others, packages, read, shipped, tree } from './parts.ts';
import type { Part } from './parts.ts';

const page = 'docs/concepts/licenses.md';

// value: a part as the page names it, with a link where its license asks for its source.
const cell = ({ name, source }: Part) =>
    source === undefined ? `\`${name}\`` : `[\`${name}\`](${source})`;

// value: the rows of the page for some parts, those of one license together, cut where a row grows too long to read.
function rows(parts: readonly Part[]): readonly string[] {
    const by = Map.groupBy(parts, ({ license }) => license);
    const sorted = [...by].toSorted(
        ([one, some], [other, more]) => more.length - some.length || one.localeCompare(other, 'en'),
    );
    return sorted.flatMap(([license, some]) => {
        const cut: string[] = [];
        for (const name of some.map(cell)) {
            const last = cut.at(-1);
            if (last === undefined || last.length + name.length > 290) {
                cut.push(name);
            } else {
                cut[cut.length - 1] = `${last}, ${name}`;
            }
        }
        return cut.map((names) => `| ${license} | ${names} |`);
    });
}

const { bun, parts: held } = inside();
if (bun !== read('.bun-version').trim()) {
    throw new Error(`the parts inside Bun are those of ${bun}: make bun-parts`);
}
const app = crates('apps/desktop/native');
const door = crates('packages/native/door');
const parts = [
    ...new Map(
        [...others(), ...packages(shipped), ...door, ...app].map((one) => [one.name, one]),
    ).values(),
];
const bare = parts.filter(({ texts }) => texts.length === 0).map(({ name }) => name);
if (bare.length > 0) {
    throw new Error(`no text of the license of ${bare.join(', ')}`);
}

writeFileSync(join(tree, 'apps/desktop/native/Credits.rtf'), notices(parts, read('LICENSE')));

// value: the page with one of its tables written again, the one whose second column has this title.
function tabled(text: string, title: string, some: readonly Part[]): string {
    const old = new RegExp(String.raw`\| License +\| ${title}[^\n]*\n(?:\|[^\n]*\n)+`, 'u');
    if (!old.test(text)) {
        throw new Error(`${page} holds no table of ${title}`);
    }
    const table = [`| License | ${title} |`, '| --- | --- |', ...rows(some)].join('\n');
    return text.replace(old, () => `${table}\n`);
}
// value: pnpm lists optional peers beside optional packages. Keep their transitive names
// value: separate from the versions that ship in the app.
function choices(text: string): string {
    const area =
        /(?<start><summary>Optional packages in the lockfile<\/summary>)[\s\S]*?<\/details>/u;
    if (!area.test(text)) {
        throw new Error(`${page} holds no list of optional packages`);
    }
    const names = new Set(optional.map((key) => label(key).replace(/ .*$/u, '')));
    const groups = Map.groupBy([...names].toSorted(), (name) =>
        name.startsWith('@') ? name.split('/')[0] : name.slice(0, 1).toUpperCase(),
    );
    const lines = [...groups].map(
        ([initial, group]) => `- **${initial}** ${group.map((name) => `\`${name}\``).join(', ')}`,
    );
    return text.replace(
        area,
        (_, start: string) => `${start}\n\n${lines.join('\n')}\n\n</details>`,
    );
}
const first = tabled(choices(read(page)), 'Crates', app);
writeFileSync(join(tree, page), tabled(first, 'Parts of Bun', held));

// value: the crates a lockfile holds and no release takes, those of another platform or of the build alone.
const unshipped = Object.fromEntries(
    Object.entries({ 'apps/desktop/native': app, 'packages/native/door': door }).map(
        ([folder, taken]) => {
            const names = new Set(taken.map(({ name }) => name));
            return [folder, locked(folder).filter((name) => !names.has(name))];
        },
    ),
);
writeFileSync(
    join(tree, 'specs/shipped/licenses/__fixtures__/unshipped.json'),
    `${JSON.stringify(unshipped, undefined, 4)}\n`,
);
