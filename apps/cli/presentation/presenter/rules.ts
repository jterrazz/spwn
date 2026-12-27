import type { View } from '../ui/view.ts';
import { drawn } from './document.ts';
import { list, text } from './read.ts';

// value: the caveat belongs beside its rule's sentence in the listing. JSON keeps it as a separate field.
function row(rule: unknown): unknown {
    if (typeof rule !== 'object' || rule === null || !('caveat' in rule)) {
        return rule;
    }
    const { caveat, ...rest } = rule;
    return typeof caveat === 'string'
        ? { ...rest, sentence: `${text(rule, 'sentence')} ${caveat}` }
        : rule;
}

export function listed(document: unknown): View {
    return drawn({ rules: list(document, 'rules').map(row), upkeep: text(document, 'upkeep') });
}
