import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

import type { Engine } from '../../../application/gateway/engine.ts';
import type { Shell } from '../../../application/gateway/shell.ts';
import { dragged, toggled } from '../../../application/navigation/state.ts';
import type { Navigated } from '../../../application/navigation/state.ts';
import { desk, WAITING } from './desk.ts';
import type { Desk } from './desk.ts';
import { called } from './formed.ts';
import { Foot, Switch, Tree } from './frame.tsx';
import { Confirming } from './sheet.tsx';
import { Icon } from './icons.tsx';
import { Page, Top } from './main.tsx';
import { keyed } from './moves.ts';
import type { Act } from './moves.ts';

// value: the width of the collapsed bar, in pixels.
const RAIL = 56;

// invariant: the edge is dragged by the pointer it captured, and the bar follows it with no transition; its handle
// invariant: is a button of its own, which a press never drags. A drag is measured from the bar as it was when the
// invariant: drag began, so a bar dragged down to its collapse keeps the width it had, and expands back to it.
function Edge({
    act,
    drag,
    state,
}: {
    readonly act: Act;
    readonly drag: (dragging: boolean) => void;
    readonly state: Navigated;
}): ReactElement {
    const before = useRef<Navigated | undefined>(undefined);
    const stop = (): void => {
        before.current = undefined;
        drag(false);
    };
    return (
        <div
            className="rz"
            onPointerCancel={stop}
            onPointerDown={(event) => {
                if (event.target instanceof Element && event.target.closest('.grab') !== null) {
                    return;
                }
                before.current = state;
                drag(true);
                event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
                const from = before.current;
                const win = event.currentTarget.closest('.win');
                if (from !== undefined && win !== null) {
                    const at = event.clientX - win.getBoundingClientRect().left;
                    act(() => dragged(from, at));
                }
            }}
            onPointerUp={stop}
            title="Drag to resize"
        >
            <button
                aria-label="Collapse or expand the navigation"
                className="grab"
                onClick={() => {
                    act(toggled);
                }}
                type="button"
            >
                <Icon name="back" />
            </button>
        </div>
    );
}

function named(state: Navigated, dragging: boolean): string {
    return ['win', state.collapsed ? 'col' : '', dragging ? 'drag' : '']
        .filter((name) => name !== '')
        .join(' ');
}

/**
 * The desktop, drawn from its desk: the bar with its switch, its tree and its foot, the top bar and the page. Each
 * part is drawn again when what it shows changes and is never replaced, so a row keeps its focus, the page its
 * scroll and what is mounted in it. The shell is told once a line of the engine is drawn.
 */
export function Desktop({
    held,
    shell,
}: {
    readonly held: Desk;
    readonly shell: Shell;
}): ReactElement {
    const { asking, line, navigation, pending, read, state, told } = useSyncExternalStore(
        held.watch,
        held.held,
        held.held,
    );
    const hands = useMemo(
        () => ({ act: held.make, again: held.again, pending, pick: held.pick }),
        [held, pending],
    );
    const [dragging, drag] = useState(false);
    const win = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        win.current?.style.setProperty('--nw', `${state.collapsed ? RAIL : state.width}px`);
    }, [state.collapsed, state.width]);
    useEffect(() => {
        if (line !== WAITING) {
            shell.drawn();
        }
    }, [line, shell]);
    return (
        <div className={named(state, dragging)} data-space={state.space} ref={win}>
            <aside className="nav">
                <div className="nav-top" data-tauri-drag-region />
                <Switch act={held.act} space={state.space} />
                <Tree act={held.act} navigation={navigation} state={state} />
                <Foot
                    act={held.act}
                    line={line}
                    state={state}
                    waits={navigation.waiting?.settings ?? 0}
                />
                <Edge act={held.act} drag={drag} state={state} />
            </aside>
            <section className="main">
                <Top act={held.act} navigation={navigation} state={state} />
                <Page
                    hands={hands}
                    line={line}
                    navigation={navigation}
                    read={read}
                    state={state}
                    told={told}
                />
                {asking === undefined ? undefined : (
                    <Confirming action={asking} answer={held.answer} key={called(asking)} />
                )}
            </section>
        </div>
    );
}

/**
 * The desktop, opened in the element it is given, over one engine and one shell. A press, a key or a drag of the
 * edge moves the navigation, and what it keeps is handed to the shell at each move.
 */
export function open(root: HTMLElement, engine: Engine, shell: Shell): () => void {
    const held = desk(engine, shell);
    const listening = new AbortController();
    root.ownerDocument.addEventListener(
        'keydown',
        (event) => {
            held.act((state) =>
                keyed(state, { command: event.metaKey, control: event.ctrlKey, key: event.key }),
            );
        },
        { signal: listening.signal },
    );
    const drawn = createRoot(root);
    flushSync(() => {
        drawn.render(<Desktop held={held} shell={shell} />);
    });
    return () => {
        listening.abort();
        held.close();
        drawn.unmount();
    };
}
