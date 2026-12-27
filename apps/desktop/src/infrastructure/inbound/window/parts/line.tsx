import type { ReactElement } from 'react';

import { usePage } from '../shell/context.tsx';
import { Icon } from './icons.tsx';

// value: a line to run in a terminal, with the button that copies it.
export function CommandLine({ line }: { readonly line: string }): ReactElement {
    const { begin } = usePage();
    return (
        <div className="cmdline">
            <code title={line}>{line}</code>
            <button
                aria-label="Copy the command"
                className="btn sm ghost"
                onClick={() => {
                    begin(async () => {
                        await globalThis.navigator.clipboard?.writeText(line);
                    });
                }}
                type="button"
            >
                <Icon name="copy" /> Copy
            </button>
        </div>
    );
}

// value: the line for whoever prefers a terminal, folded: the page's own way comes first.
export function InTerminal({ line }: { readonly line: string }): ReactElement {
    return (
        <details className="in-terminal">
            <summary className="disc">In a terminal</summary>
            <CommandLine line={line} />
        </details>
    );
}
