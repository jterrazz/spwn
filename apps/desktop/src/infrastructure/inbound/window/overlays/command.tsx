import type { ReactElement } from 'react';

import type { Command } from '../../../../application/fleet/commands.ts';
import { Icon } from '../parts/icons.tsx';
import type { Copy } from './copy.ts';

export function Keycap({ children }: { readonly children: string }): ReactElement {
    return (
        <kbd aria-hidden="true" className="kc">
            {children}
        </kbd>
    );
}

// invariant: a command the source carries is printed whole with its Copy; one it does not is said closed, marked
// invariant: `data-closed`, and no line is invented for it. A hidden value is drawn veiled, and copied exact.
export function CommandLine({
    command,
    copy,
    shown = false,
}: {
    readonly command: Command;
    readonly copy: Copy;
    readonly shown?: boolean;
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
            <code>{shown ? command.line : (command.veiled ?? command.line)}</code>
            <button
                aria-label="Copy the command"
                className="btn sm ghost"
                onClick={() => {
                    copy(command.line, command.veiled !== undefined);
                }}
                type="button"
            >
                <Icon name="copy" /> Copy
            </button>
        </div>
    );
}
