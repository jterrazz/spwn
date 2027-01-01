import type { Tab } from '@spwn/components/graphite';
import { useRef } from 'react';
import type { KeyboardEvent, ReactElement } from 'react';

import { plural } from '../../../../../application/fleet/said.ts';
import { Icon } from '../../parts/icons.tsx';
import { AdaptiveTabs } from '../../shell/adaptive.tsx';
import { usePage } from '../../shell/context.tsx';
import type { TabItem } from './tabs.ts';

function tabOf(item: TabItem): Tab {
    return {
        ...(item.count === undefined
            ? {}
            : { count: { label: plural(item.count, 'problem'), n: item.count } }),
        extension: item.extension,
        ...(item.icon === undefined ? {} : { icon: <Icon name={item.icon} /> }),
        id: item.id,
        label: item.label,
        title: item.extension ? `Added by the ${item.label} extension` : undefined,
    };
}

// invariant: a tab pressed opens its address, which Back returns from; an arrow key moves to the next tab in place,
// the address replaced, so the focus stays on the tab and the next arrow moves on.
export function Bar({
    items,
    machine,
    open,
}: {
    readonly items: readonly TabItem[];
    readonly machine: string;
    readonly open: string;
}): ReactElement {
    const { filter, open: go } = usePage();
    const keyed = useRef(false);
    const pick = (tab: string): void => {
        const to = { machine, page: 'machine', tab } as const;
        if (keyed.current) {
            keyed.current = false;
            filter(to);
            return;
        }
        go(to);
    };
    const arrowed = (event: KeyboardEvent<HTMLDivElement>): void => {
        keyed.current = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
    };
    return (
        <div onKeyDownCapture={arrowed} style={{ display: 'contents' }}>
            <AdaptiveTabs
                items={items.map(tabOf)}
                key={machine}
                label="Sections"
                open={open}
                pick={pick}
            />
        </div>
    );
}
