import type { ReactElement } from 'react';

import type { Command } from '../../../../application/fleet/commands.ts';
import { Icon } from '../parts/icons.tsx';

export function Keycap({ children }: { readonly children: string }): ReactElement {
    return (
        <kbd aria-hidden="true" className="kc">
            {children}
        </kbd>
    );
}

// invariant: a command the source carries is printed whole with its Copy; one it does not is said closed, marked
// invariant: `data-closed`, and no line is invented for it.
export function CommandLine({
    command,
    copy,
}: {
    readonly command: Command;
    readonly copy: (line: string) => void;
}): ReactElement {
    if ('waits' in command) {
        return (
            <div className="cmdline" data-closed="" style={{ marginTop: 'var(--sp1)' }}>
                <code>Not built yet</code>
            </div>
        );
    }
    return (
        <div className="cmdline" style={{ marginTop: 'var(--sp1)' }}>
            <code>{command.line}</code>
            <button
                aria-label="Copy the command"
                className="btn sm ghost"
                onClick={() => {
                    copy(command.line);
                }}
                type="button"
            >
                <Icon name="copy" /> Copy
            </button>
        </div>
    );
}
