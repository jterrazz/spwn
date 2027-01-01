import { Brand, Mascot, SearchButton } from '@spwn/components/graphite';
import { useRef } from 'react';
import type { ReactElement } from 'react';

import { path } from '../../../../application/routes/route.ts';
import type { Route } from '../../../../application/routes/route.ts';
import { Appearance } from './appearance.tsx';
import { Btn } from './controls.tsx';
import type { Drawer } from './drawer.ts';
import { Navigator } from './navigation.tsx';
import { Refused } from './refused.tsx';
import { current } from './tree.tsx';
import { engineName, plural } from './view.ts';
import type { ShellView } from './view.ts';

export function Badge({ now }: { readonly now: null | number }): null | ReactElement {
    const before = useRef(now);
    const ticked = now !== null && before.current !== null && now < before.current;
    before.current = now;
    if (now === null) {
        return (
            <span aria-label="Needs not read yet" className="nb unread">
                —
            </span>
        );
    }
    if (now === 0) {
        return null;
    }
    return (
        <span aria-label={plural(now, 'need')} className={ticked ? 'nb tick' : 'nb'}>
            {now}
        </span>
    );
}

function EngineLine({ at, view }: { readonly at: string; readonly view: ShellView }): ReactElement {
    const name = engineName(view);
    return (
        <nav aria-label="Set up" className="nfoot">
            {view.engine.absent === undefined ? null : <Refused line={view.engine.absent} />}
            {view.engine.absent === undefined && !view.engine.said.startsWith('Engine ready') && (
                <span className="sp-engine">{view.engine.said}</span>
            )}
            <div className="eng" title={name}>
                <Btn
                    aria-current={at.startsWith('journal') ? 'page' : current(at, 'settings')}
                    i="preferences"
                    title="Settings"
                    to="settings"
                >
                    Settings
                </Btn>
                <Appearance />
            </div>
        </nav>
    );
}

export function Sidebar({
    find,
    drawer,
    route,
    view,
}: {
    readonly drawer: Drawer;
    readonly find: () => void;
    readonly route: Route;
    readonly view: ShellView;
}): ReactElement {
    const at = path(route);
    return (
        <>
            <div className="lights" data-tauri-drag-region="deep">
                <Brand className="spwn-brand" mark={<Mascot />}>
                    spwn
                </Brand>
                {drawer.small && (
                    <Btn
                        aria-label="Close sidebar"
                        i="x"
                        onClick={() => {
                            drawer.show(false);
                        }}
                    />
                )}
            </div>
            <SearchButton
                className="side-find"
                onPress={find}
                opensDialog
                shortcut="⌘K"
                shortcutKeys="Meta+K Control+K"
                variant="field"
            />
            <Navigator badge={<Badge now={view.now} />} drawer={drawer} view={view} />
            <EngineLine at={at} view={view} />
        </>
    );
}
