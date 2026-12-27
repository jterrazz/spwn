import type { Meta } from '@spwn/core/kernel/call/call';
import { skill } from '@spwn/core/kernel/generator/generator';
import { channelOf, channels } from '@spwn/core/kernel/program/channels';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const tree = fileURLToPath(new URL('../../../../', import.meta.url));

// value: the pages an agent reads to use a brick, `<brick>/skill/SKILL.md`, by their path from the root, in order.
export function skillPages(): readonly string[] {
    return [
        'packages/core/*/*/skill/SKILL.md',
        'packages/extensions/*/*/skill/SKILL.md',
        'packages/primitives/*/skill/SKILL.md',
    ]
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

const notes: Readonly<Record<string, string>> = {
    'machines.exec':
        'Before launch, `--json` can format a Spwn refusal. Once started, SSH passes through its streams and exit status even in a script. Spwn does not wrap the output in JSON.',
    'machinefile.apply':
        'Ordinary plans exclude removals. If a removal preview is too long, the engine refuses even with `--seen`. Narrow the work and request a complete preview with a fresh digest.',
    'sources.list':
        'The files you edit in a clone are never read and never counted: its line says `dirty: not counted`. A clone that cannot be read is listed with the code of its failure, `library.clone-foreign` or `library.unreadable`, beside the others.',
    'sources.add':
        "A clone of yours is read through git's objects alone, at the commit its HEAD named when it was added: the files you are editing in it are never read, and nothing is fetched, checked out or written in it. After a `git pull` in it, run `sources update <name>`: until then every read of it is `library.clone-moved`.",
};

// invariant: a page keeps its own name, its purpose and the calls it lists, in its order; each call's section is
// written again from the call's declaration as the program declares it, with the program of the sources' channel, so
// a word of a declaration changed is changed on its page. A call the program no longer declares leaves its page; a page
// none of whose calls the program declares, of an extension the program does not list, stays as it was written.
export function emitSkill(text: string, declared: ReadonlyMap<string, Meta>): string {
    const name = /^name: (?<name>.*)$/mu.exec(text)?.groups?.name ?? '';
    const purpose = /^description: (?<purpose>.*)$/mu.exec(text)?.groups?.purpose ?? '';
    const listed = [...text.matchAll(/^## (?<noun>\S+) (?<verb>\S+)$/gmu)].flatMap((heading) => {
        const meta = declared.get(`${heading.groups?.noun ?? ''}.${heading.groups?.verb ?? ''}`);
        if (meta === undefined) {
            return [];
        }
        const note = notes[meta.name];
        return [note === undefined ? meta : { ...meta, note }];
    });
    return listed.length === 0
        ? text
        : skill(channels[channelOf(undefined)].leaf, name, purpose, listed);
}
