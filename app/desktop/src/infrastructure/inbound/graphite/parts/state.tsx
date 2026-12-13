import type { ReactElement } from 'react';

import { Dot } from '../../../../../../../ui/components/package/src/graphite/index.ts';
import type { Tone } from '../../../../../../../ui/components/package/src/graphite/index.ts';

// invariant: what is normal is drawn without a word, which stays for a screen reader and in the tooltip; what is not normal keeps its word (F1 A).
export function StateWord({
    normal,
    tone,
    word,
}: {
    readonly normal: boolean;
    readonly tone: Tone;
    readonly word: string;
}): ReactElement {
    if (normal) {
        return (
            <span className="st" title={word}>
                <Dot tone={tone} />
                <span className="vh-only">{word}</span>
            </span>
        );
    }
    return (
        <span className="st">
            <Dot tone={tone} />
            {word}
        </span>
    );
}
