import { guest } from '@spwn/core/kernel/configuration/place';

import { held, text } from './read.ts';

function texts(value: unknown): boolean {
    return Array.isArray(value) && value.every((one) => typeof one === 'string');
}

// invariant: a document of two lists of texts, `steps` and `writes`, and nothing beside but its mark and its digest, is the plan `--plan` answers,
// whatever the call asked: it is known by itself, so no presenter of a call's own answer ever draws it.
export function isForetold(document: unknown): boolean {
    return (
        typeof document === 'object' &&
        document !== null &&
        Object.keys(document)
            .filter((key) => key !== 'seen' && key !== 'digest')
            .toSorted()
            .join(' ') === 'steps writes' &&
        texts(held(document, 'steps')) &&
        texts(held(document, 'writes'))
    );
}

// value: a plan as a person reads it: its mark and its digest are for the face that hands them back. Inside a machine
// the command is that face, so its mark is drawn, to be typed after `--seen`.
export function foretold(document: unknown, inside = guest): unknown {
    const seen = inside ? text(document, 'seen') : '';
    return {
        ...(seen === '' ? {} : { seen }),
        steps: held(document, 'steps'),
        writes: held(document, 'writes'),
    };
}
