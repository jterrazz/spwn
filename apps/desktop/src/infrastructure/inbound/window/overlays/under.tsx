import type { ReactNode } from 'react';

import { changesSaid } from '../../../../application/fleet/changed.ts';
import type { Change } from '../../../../application/fleet/changed.ts';
import type { LibraryEntry } from '../../../../application/fleet/model.ts';
import { STAGES } from '../../../../application/fleet/stage.ts';
import type { Failed, Setup } from '../../../../application/fleet/stage.ts';
import { Ahead } from '../pages/library/offer.tsx';
import { identity } from '../pages/library/title.ts';
import { Worded } from '../parts/worded.tsx';

// value: a plugin by the title it has in the Library, and any other thing in its own words.
function titled(library: readonly LibraryEntry[], about: string): string {
    const entry = library.find(({ name }) => name === about);
    return entry ? identity(entry).title : about.replace('@spwn/', '');
}

// value: the most things said by name before the rest is counted.
const MOST = 3;

const countOf = (count: number): string =>
    `${count === 1 ? '1 thing is' : `${String(count)} things are`} not as you were shown.`;

// invariant: what changed is said in plain words. The engine's own sentences stay whole, one press away.
function Differs({
    changes,
    library,
}: {
    readonly changes: readonly Change[];
    readonly library: readonly LibraryEntry[];
}): ReactNode {
    const said = changesSaid(changes, (about) => titled(library, about));
    const more = said.length - MOST;
    return (
        <section className="differs">
            <h2>Something changed</h2>
            {said.slice(0, MOST).map((line) => (
                <p key={line}>{line}</p>
            ))}
            {more > 0 ? <p>And {more} more.</p> : null}
            <p>{said.length === 0 ? countOf(changes.length) : null} Nothing was installed.</p>
            <details className="exact">
                <summary className="lnk">What changed, word for word</summary>
                <ul>
                    {changes.map(({ says }) => (
                        <li key={says}>
                            <Worded said={says} />
                        </li>
                    ))}
                </ul>
            </details>
        </section>
    );
}

// value: what is kept, and what the one button does next, for each act that can stop a setup.
const NEXT: Readonly<Record<string, string>> = {
    'machines.start': 'Nothing was installed. Continue asks to start it again.',
    'machinefile.apply':
        'What was already installed stays. Continue lists what is left and asks you before installing it.',
    'checks.run': 'Nothing was changed. Continue asks to check it again.',
};

// invariant: what stopped is said for a person first; the sentence of the engine stays whole under it.
function Stopped({ failed: { act, said } }: { readonly failed: Failed }): ReactNode {
    return (
        <section className="differs">
            <p>{NEXT[act]}</p>
            <p className="t3">
                Spwn’s engine said: <Worded said={said} />
            </p>
        </section>
    );
}

// invariant: no time left is ever made up. An installation says that it is long, then what it is at.
function Slow({
    doing,
    library,
}: {
    readonly doing: string | undefined;
    readonly library: readonly LibraryEntry[];
}): ReactNode {
    return (
        <section className="differs">
            <p>This can take several minutes. Keep Spwn open.</p>
            {doing === undefined ? null : (
                <p className="t3" role="status">
                    Now: {titled(library, doing)}
                </p>
            )}
        </section>
    );
}

const UNSEEN =
    'Part of this job could be read only once the computer was running, so Spwn asks you before it installs anything.';

// value: what is there to read under a computer on its way: what parts its plan from the one shown, then what it will do.
export function Under({
    file,
    library,
    setup,
}: {
    readonly file: string | undefined;
    readonly library: readonly LibraryEntry[];
    readonly setup: Setup | undefined;
}): ReactNode {
    if (setup === undefined) {
        return null;
    }
    const changes = setup.differs ?? [];
    return (
        <>
            {setup.busy === true && setup.at === STAGES.install ? (
                <Slow doing={setup.doing} library={library} />
            ) : null}
            {setup.failed ? <Stopped failed={setup.failed} /> : null}
            {setup.unseen === true ? <p>{UNSEEN}</p> : null}
            {changes.length === 0 ? null : <Differs changes={changes} library={library} />}
            <Ahead file={file} library={library} />
        </>
    );
}
