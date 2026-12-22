import type { ReactElement } from 'react';

import type { Foreseen } from '../../../../application/fleet/foreseen.ts';

// value: what a press agrees to beyond the list: what nobody can know yet, always said, and each step word for word.
export function Foretold({ seen }: { readonly seen: Foreseen }): ReactElement {
    const { notices, plugins, steps, unknown } = seen;
    return (
        <>
            {plugins.some((one) => one.admin) ? (
                <p className="hint">
                    Some tools need administrator rights inside the new computer, never on this Mac.
                </p>
            ) : null}
            {unknown.length + notices.length === 0 ? null : (
                <div className="unknowns">
                    <h3>Known only once it exists</h3>
                    <ul>
                        {[...unknown, ...notices].map((says) => (
                            <li key={says}>{says}</li>
                        ))}
                    </ul>
                </div>
            )}
            <details className="exact">
                <summary className="lnk">Exact steps</summary>
                <ol className="conseq">
                    {steps.map(({ does, root, run }) => (
                        <li key={`${does} ${run}`}>
                            <span>
                                {does}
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
