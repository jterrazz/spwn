import type { ReactElement } from 'react';

export type Tone = 'bad' | 'busy' | 'off' | 'ok' | 'warn';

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
                <i aria-hidden="true" className="dot" data-tone={tone} />
                <span className="vh-only">{word}</span>
            </span>
        );
    }
    return (
        <span className="st">
            <i aria-hidden="true" className="dot" data-tone={tone} />
            {word}
        </span>
    );
}
