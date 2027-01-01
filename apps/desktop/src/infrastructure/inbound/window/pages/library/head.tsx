import { PageHead } from '@spwn/components/graphite';
import type { ReactElement, ReactNode } from 'react';

import type { Route } from '../../../../../application/routes/route.ts';
import { Cut } from '../../parts/dated.tsx';
import { AdaptiveTabs } from '../../shell/adaptive.tsx';

export type Tab = 'build' | 'gallery' | 'images';

// value: the Machinefiles navigation is shared by the editor shelf, templates and system images.
export function Head({
    actions,
    date,
    open,
    tab,
}: {
    readonly actions?: ReactNode;
    readonly date: string | undefined;
    readonly open: (route: Route) => void;
    readonly tab: Tab;
}): ReactElement {
    return (
        <div className="headwrap">
            <PageHead actions={actions} sub={<Cut date={date} />} title="Machinefiles" />
            <p className="sp-caption">
                {tab === 'build'
                    ? 'Files are read from your folders as they are. Nothing changes on a machine until you apply one.'
                    : tab === 'images'
                      ? 'A system image supplies the operating system for a new machine. Check which bases are ready on this device before you build.'
                      : 'Explore available Machinefiles. Spawn one as supplied or customize a copy.'}
            </p>
            <AdaptiveTabs
                items={[
                    { id: 'build', label: 'Files' },
                    { id: 'gallery', label: 'Templates' },
                    { id: 'images', label: 'OS Images' },
                ]}
                label="Sections"
                open={tab}
                pick={(id) => {
                    open(
                        id === 'build'
                            ? { page: 'build', query: {} }
                            : id === 'images'
                              ? { page: 'images' }
                              : { page: 'library', query: {} },
                    );
                }}
            />
        </div>
    );
}
