import { plain } from '@spwn/core/kernel/schema/schema';
import type { Plain } from '@spwn/core/kernel/schema/schema';

import type { Skill } from '../../contract/documents.ts';

function mapping(value: Plain | undefined): value is ReadonlyMap<string, Plain> {
    return value instanceof Map;
}

function listing(value: Plain | undefined): value is readonly Plain[] {
    return Array.isArray(value);
}

function skillOf(value: Plain): readonly Skill[] {
    if (!mapping(value)) {
        return [];
    }
    const name = value.get('name');
    const summary = value.get('summary');
    return typeof name === 'string' && typeof summary === 'string' ? [{ name, summary }] : [];
}

// value: the skills a plugin installs, each with the sentence its own file gives it, in the order of that file.
export function skillsIn(raw: Uint8Array): readonly Skill[] {
    const document = plain(raw);
    const skills = mapping(document) ? document.get('skills') : undefined;
    return listing(skills) ? skills.flatMap(skillOf) : [];
}
