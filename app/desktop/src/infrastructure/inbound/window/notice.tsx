import { useContext } from 'react';
import type { ReactElement } from 'react';

import type { EngineLine } from '../../../application/gateway/engine.ts';
import { Named, said } from './engine-line.ts';
import { Fresh } from './form.tsx';
import { SHORT } from './frame.tsx';
import type { Freshen } from './freshened.ts';

/**
 * What the page says while the engine does not run: its state, its sentence, and, for an engine that refused its
 * memory as one of another shape, the repair under its words where the shell can make it (plan amendment 178); no
 * other refusal offers one.
 */
export function Notice({
    fresh,
    line,
}: {
    readonly fresh: Freshen | undefined;
    readonly line: EngineLine;
}): ReactElement | undefined {
    const app = useContext(Named);
    if (line.state === 'running' || line.state === 'demo') {
        return undefined;
    }
    return (
        <div className="nb" data-engine={line.state}>
            <span className="idot" />
            <div>
                <b>{SHORT[line.state]}</b>
                <span>{said(line, app)}</span>
                {line.state === 'absent' && line.fresh === true && fresh !== undefined ? (
                    <Fresh fresh={fresh} />
                ) : undefined}
            </div>
        </div>
    );
}
