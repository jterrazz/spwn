import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Skill } from '../../contract/documents.ts';
import { references } from '../domain/layout.ts';
import { named, resolved, shipped } from '../domain/name.ts';
import { skillsIn } from '../domain/skills.ts';
import type { Sources } from './gateway/gateways.ts';
import { entriesOf, textOf } from './reading.ts';

// value: the text of a file that ships, by the name another one gives it; none for a name nothing of the store bears.
async function shippedText(
    sources: Sources,
    context: Context,
    written: string,
): Promise<Uint8Array | undefined> {
    const name = resolved(named(written), shipped);
    const [entries] = await entriesOf(context, sources.shipped, sources);
    const entry = entries.find((one) => name.source === shipped && one.base === name.base);
    return entry === undefined ? undefined : await textOf(context, sources.shipped, entry, written);
}

// value: the skills a file that ships installs, in the order a machine takes them: its packs, then its plugins, each
// after the ones it requires; a file named twice is read once.
async function installed(
    sources: Sources,
    context: Context,
    raw: Uint8Array,
    seen: Set<string>,
): Promise<readonly Skill[]> {
    const skills: Skill[] = [];
    for (const name of references(raw)) {
        const text = seen.has(name) ? undefined : await shippedText(sources, context, name);
        seen.add(name);
        if (text !== undefined) {
            skills.push(...(await installed(sources, context, text, seen)));
        }
    }
    return [...skills, ...skillsIn(raw)];
}

// invariant: a job shows the skills its card names in the words of the plugin that installs each, never in words of its
// own, and shows none as soon as one of them is installed by nothing: a person is promised only what the machine gets.
export async function shownSkills(
    sources: Sources,
    context: Context,
    raw: Uint8Array,
    names: readonly string[],
): Promise<{ readonly skills?: readonly Skill[] }> {
    if (names.length === 0) {
        return {};
    }
    const skills = new Map<string, Skill>();
    for (const one of await installed(sources, context, raw, new Set())) {
        if (names.includes(one.name) && !skills.has(one.name)) {
            skills.set(one.name, one);
        }
    }
    return names.every((name) => skills.has(name)) ? { skills: [...skills.values()] } : {};
}
