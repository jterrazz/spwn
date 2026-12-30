import { useContext, useEffect, useState } from 'react';
import type { ReactElement } from 'react';

import { absentSaid } from '../../../../application/fleet/rules.ts';
import type { Absent } from '../../../../application/fleet/rules.ts';
import { named } from '../../../../application/gateway/shell.ts';
import type { Freshened, Shell } from '../../../../application/gateway/shell.ts';
import type { Begin } from '../../../../application/gateway/work.ts';
import { PageGiven } from './context.tsx';

/** What the window says of a fresh memory: the button, the question it asks, its two answers. */
export const FRESH = {
    ask: 'Start with a fresh memory',
    asking: "Spwn moves memory.db aside, under a new name in its folder, and starts its engine with an empty memory. Nothing is deleted, and your machines' disks stay.",
    no: 'Cancel',
    yes: 'Move it aside and start',
} as const;

// value: where the owner stands with a fresh memory: not asked, asked, the yes given and being done, or what it became.
type Freshening =
    | Freshened
    | { readonly state: 'asked' }
    | { readonly state: 'moving' }
    | { readonly state: 'none' };

// value: words of the process as a sentence of the window: a capital first, a full stop last.
function sentence(words: string): string {
    const trimmed = words.trim().replace(/\.$/v, '');
    return `${trimmed.charAt(0).toUpperCase()}${trimmed.slice(1)}.`;
}

/** invariant: Report the resulting state using the same wording as the window. */
function freshSaid(done: Freshened): string {
    return done.state === 'aside'
        ? `memory.db was set aside as ${done.aside}. The engine starts again with an empty memory.`
        : sentence(done.why);
}

type Asked = {
    readonly app: string;
    readonly begin: Begin;
    readonly fresh: NonNullable<Shell['fresh']>;
};

// invariant: the repair of a memory of another shape runs only on the owner's yes: a press asks
// invariant: first, saying what moves and that nothing is deleted, and only the yes is handed to the shell, in the
// invariant: work the window holds; Cancel hands nothing, and what the yes became is said.
function Fresh({ app, begin, fresh }: Asked): ReactElement {
    const [stage, staged] = useState<Freshening>({ state: 'none' });
    if (stage.state === 'aside') {
        return <p role="status">{freshSaid(stage)}</p>;
    }
    if (stage.state === 'none' || stage.state === 'refused') {
        return (
            <>
                {stage.state === 'refused' ? <p role="status">{freshSaid(stage)}</p> : null}
                <button
                    className="btn sm pri"
                    onClick={() => {
                        staged({ state: 'asked' });
                    }}
                    type="button"
                >
                    {FRESH.ask}
                </button>
            </>
        );
    }
    const moving = stage.state === 'moving';
    return (
        <div aria-label={FRESH.ask} className="fresh" role="group">
            <p>{named(FRESH.asking, app)}</p>
            <button
                className="btn sm dng"
                disabled={moving}
                onClick={() => {
                    staged({ state: 'moving' });
                    begin(async () => {
                        staged(await fresh());
                    });
                }}
                type="button"
            >
                {FRESH.yes}
            </button>
            <button
                className="btn sm"
                disabled={moving}
                onClick={() => {
                    staged({ state: 'none' });
                }}
                type="button"
            >
                {FRESH.no}
            </button>
        </div>
    );
}

// value: how long the app tries before the owner is asked to act: the waits between its five starts, 31 s in all
// value: (native/src/engine_child.rs, `AGAIN`), and the time its last start takes to answer.
export const PATIENCE = 45_000;

// invariant: an app that starts its engine again by itself asks nothing of the owner: a line with no reason waits until
// invariant: the app gave up, while the line under the title says the cut; a reason is said at once.
function useSaid(line: Absent): boolean {
    const [spent, setSpent] = useState(false);
    useEffect(() => {
        const timer = globalThis.setTimeout(() => {
            setSpent(true);
        }, PATIENCE);
        return () => {
            globalThis.clearTimeout(timer);
        };
    }, []);
    return spent || line.at === undefined || line.unplaced !== undefined;
}

// invariant: while nobody answers, the sidebar says why in the engine's own sentence, in the name of the app its
// invariant: shell names, and offers the fresh memory only under a line that says it repairs the refusal, where the
// invariant: shell can set the memory aside; drawn outside a shell that names an app, it says nothing.
export function Refused({ line }: { readonly line: Absent }): null | ReactElement {
    const given = useContext(PageGiven);
    const shell = given?.shell;
    const said = useSaid(line);
    if (given === null || shell === undefined || !said) {
        return null;
    }
    return (
        <div className="engsaid" data-engine="absent">
            <p role="status">{absentSaid(line, shell.app)}</p>
            {line.fresh === true && shell.fresh !== undefined ? (
                <Fresh app={shell.app} begin={given.begin} fresh={shell.fresh} />
            ) : null}
        </div>
    );
}
