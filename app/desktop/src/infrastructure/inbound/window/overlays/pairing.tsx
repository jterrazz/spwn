import { Dot } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type { Command } from '../../../../application/fleet/commands.ts';
import { CommandLine } from './command.tsx';
import { Cancel, Sheet } from './sheet.tsx';

// invariant: a code the source does not serve is a dash, and no command is printed for it.
export function Pairing({
    close,
    code,
    command,
    copy,
}: {
    readonly close: () => void;
    readonly code?: string | undefined;
    readonly command: Command;
    readonly copy: (line: string) => void;
}): ReactElement {
    const spelled = code === undefined ? 'No code yet' : `Code ${code.split('').join(' ')}`;
    return (
        <Sheet close={close} focus="[data-cancel]" foot={<Cancel close={close} />}>
            <h2 id="sh-t">Add a device</h2>
            <p>
                On the other computer, open Spwn and choose « Join my devices », then type this
                code. It works for 10 minutes.
            </p>
            <div aria-label={spelled} className="code6">
                {code ?? '—'}
            </div>
            <div className="waiting">
                <Dot tone="busy" />
                Waiting for the other computer…
            </div>
            {code === undefined ? null : <CommandLine command={command} copy={copy} />}
        </Sheet>
    );
}
