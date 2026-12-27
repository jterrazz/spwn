import type { ReactElement, ReactNode } from 'react';

import { Ghost } from './ghost.tsx';

export function EmptyState({
    command,
    docs,
    sentence,
    verb,
}: {
    readonly command?: string | undefined;
    readonly docs: () => void;
    readonly sentence: string;
    readonly verb?: ReactNode;
}): ReactElement {
    return (
        <div className="empty">
            <Ghost pose="sleep" size={64} />
            <span>{sentence}</span>
            <div className="acts">
                {verb}
                {command === undefined ? null : <code className="mono">{command}</code>}
                <button className="lnk small" onClick={docs} type="button">
                    Docs
                </button>
            </div>
        </div>
    );
}
