import type { ReactElement } from 'react';

import { aheadOf, foldedOf } from '../../../../application/fleet/foreseen.ts';
import type { Foreseen } from '../../../../application/fleet/foreseen.ts';
import { Worded } from '../parts/worded.tsx';

// value: what a press agrees to beyond the list: what nobody can know yet, said plainly, and each step word for word.
export function Foretold({ seen }: { readonly seen: Foreseen }): ReactElement {
    const { plugins, steps } = seen;
    return (
        <>
            {plugins.some((one) => one.admin) ? (
                <p className="hint">
                    Some tools need administrator rights inside the new computer, never on this Mac.
                </p>
            ) : null}
            {aheadOf(seen).map((says) => (
                <p className="hint" key={says}>
                    <Worded said={says} />
                </p>
            ))}
            <details className="exact">
                <summary className="lnk">Exact steps</summary>
                <ol className="conseq">
                    {steps.map(({ does, root, run }) => (
                        <li key={`${does} ${run}`}>
                            <span>
                                <Worded said={does} />
                                {root ? ' · administrator inside the new computer' : ''}
                                <code>{run}</code>
                            </span>
                        </li>
                    ))}
                </ol>
            </details>
        </>
    );
}

// value: what only the new computer can say, in the engine's words.
export function Unknowns({ seen }: { readonly seen: Foreseen }): null | ReactElement {
    const says = foldedOf(seen);
    return says.length === 0 ? null : (
        <div className="unknowns">
            <h3>Known only once it exists</h3>
            <ul>
                {says.map((one) => (
                    <li key={one}>
                        <Worded said={one} />
                    </li>
                ))}
            </ul>
        </div>
    );
}
