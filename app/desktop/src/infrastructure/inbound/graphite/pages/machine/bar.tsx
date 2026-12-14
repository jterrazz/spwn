import { Tabs } from '@spwn/components/graphite';
import type { Tab } from '@spwn/components/graphite';
import { useRef } from 'react';
import type { KeyboardEvent, ReactElement } from 'react';

import { plural } from '../../../../../application/fleet/said.ts';
import { Icon } from '../../parts/icons.tsx';
import { useNavigation } from '../../shell/navigation.tsx';
import type { TabItem } from './machine.ts';

const ARROWS = {
    left: { icon: <Icon name="back" />, label: 'Show the tabs on the left' },
    right: { icon: <Icon name="fwd" />, label: 'Show the tabs on the right' },
} as const;

function tabOf(item: TabItem): Tab {
    return {
        ...(item.count === undefined
            ? {}
            : { count: { label: plural(item.count, 'problem'), n: item.count } }),
        extension: item.extension,
        ...(item.icon === undefined ? {} : { icon: <Icon name={item.icon} /> }),
        id: item.id,
        label: item.label,
        title: item.extension
            ? item.unset
                ? 'Not set on this machine'
                : `Added by the ${item.label} extension`
            : undefined,
        unset: item.unset,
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
    const navigation = useNavigation();
    const keyed = useRef(false);
    const pick = (tab: string): void => {
        const to = { machine, page: 'machine', tab } as const;
        if (keyed.current) {
            keyed.current = false;
            navigation.filter(to);
            return;
        }
        navigation.open(to);
    };
    const arrowed = (event: KeyboardEvent<HTMLDivElement>): void => {
        keyed.current = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
    };
    return (
        <div onKeyDownCapture={arrowed} style={{ display: 'contents' }}>
            <Tabs
                arrows={ARROWS}
                items={items.map(tabOf)}
                key={machine}
                label="Sections"
                open={open}
                pick={pick}
            />
        </div>
    );
}
