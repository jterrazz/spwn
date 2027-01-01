import { useState } from 'react';

import { AS_TYPED } from '../parts/typed.ts';
import { Btn, I } from './controls.tsx';
import type { Machinefile } from './drafts.ts';
import { Software } from './editor-plugins.tsx';
import { SystemFields } from './editor-system.tsx';

type Fields = { doc: Machinefile; update: (next: Machinefile) => void };

function Check({ doc, k, t, update }: Fields & { k: string; t: string }) {
    return (
        <div className="st-row st-check">
            <code className="st-grow">{k}</code>
            <input
                {...AS_TYPED}
                aria-label={k}
                onChange={(e) => {
                    update({
                        ...doc,
                        checks: { ...doc.checks, [k]: e.target.value },
                    });
                }}
                value={t}
            />
            <Btn
                aria-label={`Remove ${k}`}
                i="x"
                onClick={() => {
                    const x = Object.fromEntries(
                        Object.entries(doc.checks ?? {}).filter(([name]) => name !== k),
                    );
                    const next: Machinefile = { ...doc, checks: x };
                    if (!Object.keys(x).length) {
                        delete next.checks;
                    }
                    update(next);
                }}
            />
        </div>
    );
}
function Checks({ doc, update }: Fields) {
    const [check, setCheck] = useState('');
    const [target, setTarget] = useState('');

    return (
        <details className="st-card sp-checks">
            <summary>
                <I n="shield-check" />
                Verification requests · {Object.keys(doc.checks ?? {}).length}
            </summary>
            <p className="mf-hint">
                These values are requests in the file. The editor does not run them.
            </p>
            {Object.entries(doc.checks ?? {}).map(([k, t]) => (
                <Check doc={doc} k={k} key={k} t={t} update={update} />
            ))}
            <div className="st-row">
                <input
                    {...AS_TYPED}
                    onChange={(e) => {
                        setCheck(e.target.value);
                    }}
                    placeholder="Check name"
                    value={check}
                />
                <input
                    {...AS_TYPED}
                    onChange={(e) => {
                        setTarget(e.target.value);
                    }}
                    placeholder="Expected"
                    value={target}
                />
                <Btn
                    disabled={
                        !/^[a-z][a-z0-9-]*$/u.test(check) ||
                        !target ||
                        Object.hasOwn(doc.checks ?? {}, check)
                    }
                    i="plus"
                    onClick={() => {
                        update({
                            ...doc,
                            checks: { ...doc.checks, [check]: target },
                        });
                        setCheck('');
                        setTarget('');
                    }}
                >
                    Add
                </Btn>
            </div>
        </details>
    );
}
export function EditorFields(props: Fields) {
    return (
        <div className="st-sequence">
            <SystemFields {...props} />
            <Software {...props} />
            <Checks {...props} />
        </div>
    );
}
