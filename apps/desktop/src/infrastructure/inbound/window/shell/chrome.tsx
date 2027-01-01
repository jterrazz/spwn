import { useContext } from 'react';

import { OverlaysGiven } from '../overlays/context.ts';
import { imagesUI as img } from './art.ts';
import { usePage } from './context.tsx';
import { Btn, useValue } from './controls.tsx';
import { useTitles } from './draft-window.tsx';
import { tabOf } from './modules.ts';
import { CopyTemplate } from './studio.tsx';

import layouts from './designs.css?inline';
import dialogs from './dialogs.css?inline';
import headerStyles from './headers.css?inline';
import css from './studio.css?inline';
import workspace from './workspace.css?inline';

export function Brand() {
    const jobNames = useTitles();
    return (
        <>
            <style href="spwn-graphite" precedence="window">
                {css +
                    layouts +
                    headerStyles +
                    dialogs +
                    workspace +
                    Object.entries(jobNames)
                        .map(([k, t]) =>
                            img[k] === undefined
                                ? ''
                                : `body .in .pcard[aria-label^="${CSS.escape(t)},"] .htile,body .spw .ph[data-template="${CSS.escape(t)}"] .htile{background:transparent url(${img[k]}) center/contain no-repeat}body .in .pcard[aria-label^="${CSS.escape(t)},"] .htile svg,body .spw .ph[data-template="${CSS.escape(t)}"] .htile svg{visibility:hidden}`,
                        )
                        .join('')}
            </style>
        </>
    );
}
export function Extras() {
    const over = useContext(OverlaysGiven);
    return (
        <Btn
            aria-label="New machine"
            cls="st-new"
            disabled={!over}
            i="plus"
            onClick={() => over?.spawn()}
            title="New machine"
        >
            <span>New machine</span>
        </Btn>
    );
}
export function Shortcuts() {
    const { route: r, fleet } = usePage();
    const ex = useValue(fleet.extensions) ?? [];
    if (r.page === 'machine') {
        const one = ex.find((e) => tabOf(e.id) === r.tab);
        return (
            <div className="st-row st-across">
                {one && (
                    <Btn i="layers" to={{ page: 'extension', id: one.id }}>
                        {one.name} across machines
                    </Btn>
                )}
            </div>
        );
    }
    if (r.page === 'machinefile') {
        return <CopyTemplate id={r.id} />;
    }
    if (r.page === 'devices') {
        return (
            <Btn i="boxes" to="machines">
                Machines
            </Btn>
        );
    }
    return null;
}
