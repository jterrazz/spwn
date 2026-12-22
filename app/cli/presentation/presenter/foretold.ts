import { held } from './read.ts';

function texts(value: unknown): boolean {
    return Array.isArray(value) && value.every((one) => typeof one === 'string');
}

// invariant: a document of two lists of texts, `steps` and `writes`, and nothing beside but its mark, is the plan `--plan` answers,
// whatever the call asked: it is known by itself, so no presenter of a call's own answer ever draws it.
export function isForetold(document: unknown): boolean {
    return (
        typeof document === 'object' &&
        document !== null &&
        Object.keys(document)
            .filter((key) => key !== 'seen')
            .toSorted()
            .join(' ') === 'steps writes' &&
        texts(held(document, 'steps')) &&
        texts(held(document, 'writes'))
    );
}
