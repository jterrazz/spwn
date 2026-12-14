import type { ReactElement } from 'react';

export type Tone = 'busy' | 'off' | 'ok' | 'warn';

// value: the status dot of the Graphite sheet, drawn as the markup it styles: this tree does not import ui/components.
export function Dot({ tone }: { readonly tone: Tone }): ReactElement {
    return <i aria-hidden="true" className="dot" data-tone={tone} />;
}
