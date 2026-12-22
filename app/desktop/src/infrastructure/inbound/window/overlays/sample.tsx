import { useState } from 'react';
import type { ReactElement } from 'react';

import type { Ran } from '../../../../application/gateway/shell.ts';
import { usePage } from '../shell/context.tsx';

// value: the sample every job of Spwn places, found where its own page tells the owner to look for it.
export const SAMPLE = ['sh', '-c', 'PATH="$HOME/.local/bin:$PATH" exec job-sample'] as const;

export type Trial = {
    readonly busy: boolean;
    readonly ran: Ran | undefined;
    readonly run: (() => void) | undefined;
};

// value: the first thing a new computer does, run in it through the app's own command line. None where nothing can
// value: run a command in a machine.
export function useSample(id: string): Trial {
    const { begin, shell } = usePage();
    const [busy, setBusy] = useState(false);
    const [ran, setRan] = useState<Ran>();
    const exec = shell?.exec;
    const run = (): void => {
        setBusy(true);
        begin(async () => {
            try {
                setRan(await exec?.(id, SAMPLE));
            } finally {
                setBusy(false);
            }
        });
    };
    return { busy, ran, run: exec === undefined ? undefined : run };
}

function saidOf(ran: Ran): string {
    if (ran.state === 'refused') {
        return ran.why;
    }
    if (ran.ended) {
        return 'It took too long and was stopped. Run job-sample in the terminal to give it more time.';
    }
    return ran.exit === 0 ? 'It worked. This is what it made:' : 'The sample stopped on an error.';
}

// invariant: what the sample wrote is shown as it wrote it. Only its exit says whether it worked.
export function Sampled({ ran }: { readonly ran: Ran }): ReactElement {
    const wrote = ran.state === 'ran' ? [ran.output, ran.said].join('\n').trim() : '';
    return (
        <section aria-live="polite" className="sampled">
            <p>{saidOf(ran)}</p>
            {wrote === '' ? null : <pre tabIndex={0}>{wrote}</pre>}
        </section>
    );
}
