import type { Meta } from '@spwn/core/kernel/call/call';
import { channelOf, channels } from '@spwn/core/kernel/configuration/channels';
import { skill } from '@spwn/core/kernel/generator/generator';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const tree = fileURLToPath(new URL('../../../../', import.meta.url));

// value: the pages an agent reads to use a brick, `<brick>/skill/SKILL.md`, by their path from the root, in order.
export function skillPages(): readonly string[] {
    return ['core/*/*/skill/SKILL.md', 'extensions/*/skill/SKILL.md', 'primitives/*/skill/SKILL.md']
        .flatMap((pattern) => [...new Bun.Glob(pattern).scanSync({ cwd: tree })])
        .toSorted();
}

// value: where a page lies, from its path from the root.
export function skillFile(page: string): string {
    return join(tree, page);
}

// value: the text of a page, read from the tree.
export function skillText(page: string): string {
    return readFileSync(skillFile(page), 'utf8');
}

// invariant: a page keeps its own name, its purpose and the calls it lists, in its order; each call's section is
// written again from the call's declaration as the program declares it, with the program of the sources' channel, so
// a word of a declaration changed is changed on its page. A call the program no longer declares leaves its page; a page
// none of whose calls the program declares, of an extension the program does not list, stays as it was written.
export function emitSkill(text: string, declared: ReadonlyMap<string, Meta>): string {
    const name = /^name: (?<name>.*)$/mu.exec(text)?.groups?.name ?? '';
    const purpose = /^description: (?<purpose>.*)$/mu.exec(text)?.groups?.purpose ?? '';
    const listed = [...text.matchAll(/^## (?<noun>\S+) (?<verb>\S+)$/gmu)].flatMap((heading) => {
        const meta = declared.get(`${heading.groups?.noun ?? ''}.${heading.groups?.verb ?? ''}`);
        return meta === undefined ? [] : [meta];
    });
    return listed.length === 0
        ? text
        : skill(channels[channelOf(undefined)].leaf, name, purpose, listed);
}
