import { PageHead, Tabs } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type { Route } from '../../../../../application/routes/route.ts';
import { Cut } from '../../parts/dated.tsx';
import { Icon } from '../../parts/icons.tsx';

export type Tab = 'gallery' | 'images';

// value: the Library's head: its name and its two tabs, Gallery and System images.
export function Head({
    date,
    open,
    tab,
}: {
    readonly date: string | undefined;
    readonly open: (route: Route) => void;
    readonly tab: Tab;
}): ReactElement {
    return (
        <div className="headwrap">
            <PageHead sub={<Cut date={date} />} title="Library" />
            <Tabs
                arrows={{
                    left: { icon: <Icon name="back" />, label: 'Show the tabs on the left' },
                    right: { icon: <Icon name="fwd" />, label: 'Show the tabs on the right' },
                }}
                items={[
                    { id: 'gallery', label: 'Gallery' },
                    { id: 'images', label: 'System images' },
                ]}
                label="Sections"
                open={tab}
                pick={(id) => {
                    open(id === 'images' ? { page: 'images' } : { page: 'library', query: {} });
                }}
            />
        </div>
    );
}
