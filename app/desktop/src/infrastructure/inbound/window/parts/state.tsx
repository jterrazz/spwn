import { Dot } from '@spwn/components/graphite';
import type { Tone } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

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
            <span aria-label={word} className="st" role="img" title={word}>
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
