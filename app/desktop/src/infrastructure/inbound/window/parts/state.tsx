import { Dot } from '@spwn/components/graphite';
import type { Tone } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import { spoken } from './worded.tsx';

// invariant: what is normal is drawn without a word, which stays for a screen reader and in the tooltip; what is not normal keeps its word (F1 A).
export function StateWord({
    normal,
    tone,
    why,
    word,
}: {
    readonly normal: boolean;
    readonly tone: Tone;
    // value: why its dot is amber while the word is a normal one.
    readonly why?: string | undefined;
    readonly word: string;
}): ReactElement {
    const said = why === undefined ? word : `${word}: ${spoken(why)}`;
    if (normal) {
        return (
            <span aria-label={said} className="st" role="img" title={said}>
                <Dot tone={tone} />
                <span className="vh-only">{word}</span>
            </span>
        );
    }
    return (
        <span className="st" title={why === undefined ? undefined : said}>
            <Dot tone={tone} />
            {word}
        </span>
    );
}
