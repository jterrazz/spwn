import { Button } from '@spwn/components/graphite';
import { useState } from 'react';
import type { ReactElement, ReactNode } from 'react';

import { isLine } from '../../../../application/fleet/repair.ts';
import { usePage } from '../shell/context.tsx';

const pieces = (said: string): readonly string[] => said.split('`');

// value: the sentence for a voice or a toast, which draw no command apart.
export const spoken = (said: string): string => pieces(said).join('');

function Line({ line }: { readonly line: string }): ReactElement {
    const [copied, setCopied] = useState(false);
    const { begin } = usePage();
    const copy = async (): Promise<void> => {
        try {
            await globalThis.navigator.clipboard.writeText(line);
            setCopied(true);
        } catch {
            setCopied(false);
        }
    };
    return (
        <span className="line">
            <code>{line}</code>{' '}
            <Button
                label="Copy the command"
                press={() => {
                    begin(copy);
                }}
                small
                weight="quiet"
            >
                {copied ? 'Copied' : 'Copy'}
            </Button>
        </span>
    );
}

// invariant: a sentence of the engine is drawn as it is; what it writes between backticks is a command with its Copy
// invariant: when it can be run as it stands, else plain words.
export function Worded({ said }: { readonly said: string }): ReactNode {
    return pieces(said).map((piece, at) =>
        at % 2 === 1 && isLine(piece) ? (
            <Line key={`${String(at)} ${piece}`} line={piece} />
        ) : (
            piece
        ),
    );
}
