import { createContext, useContext } from 'react';

import { I } from './controls.tsx';

export type Target = { id: string; name: string; anchor: HTMLButtonElement };
export const SectionContext = createContext<((target: Target) => void) | null>(null);
export function Sections({ id, name }: Pick<Target, 'id' | 'name'>) {
    const show = useContext(SectionContext);
    if (!show) {
        return null;
    }
    return (
        <button
            aria-label={`Sections for ${name}`}
            className="scope-trigger"
            onClick={(e) => {
                show({ id, name, anchor: e.currentTarget });
            }}
            popoverTarget="machine-sections"
            title={`Sections for ${name}`}
            type="button"
        >
            <I n="ellipsis" />
        </button>
    );
}
