import type { Question } from '@spwn/core/extension/display';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactElement, RefObject } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

import type { Engine, EngineLine } from '../../../application/gateway/engine.ts';
import { product } from '../../../application/gateway/shell.ts';
import type { Shell } from '../../../application/gateway/shell.ts';
import type { Work } from '../../../application/gateway/work.ts';
import { beneath, dragged, over, toggled } from '../../../application/navigation/state.ts';
import type { Navigated } from '../../../application/navigation/state.ts';
import { running } from '../../../application/operations/state.ts';
import { Blocks } from './body.tsx';
import { desk, WAITING } from './desk.ts';
import type { Desk, Held } from './desk.ts';
import { Named } from './engine-line.ts';
import { Quitting } from './form.tsx';
import { Foot, Switch, Tree } from './frame.tsx';
import { Icon } from './icons.tsx';
import { Page, Top } from './main.tsx';
import { keyed } from './moves.ts';
import type { Act } from './moves.ts';
import { useOperated } from './operated.tsx';
import { Command, Confirming } from './sheet.tsx';
import { Told } from './told.tsx';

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

// value: what is out of reach of a pointer and of a reader.
type Veiled = { readonly 'aria-hidden'?: true; readonly inert?: true };

const VEILED: Veiled = { 'aria-hidden': true, inert: true };

// invariant: while the open page is drawn over another, the window is drawn where that other is, from what was read
// invariant: of it, and takes no press and no key: it is `veiled`, out of reach of a pointer and of a reader. So is it
// invariant: while a sheet asks: the sheet is drawn over the whole window, the page drawn over it included, which is
// invariant: `asked` out of reach too, and a press beside it only leaves it (QA-FINAL-B's F1).
function useBeneath(all: Held): {
    readonly asked: Veiled;
    readonly covered: boolean;
    readonly read: Held['read'];
    readonly state: Navigated;
    readonly veiled: Veiled;
} {
    const covered = over(all.state.page);
    const state = useMemo(
        () => (covered ? { ...all.state, page: beneath(all.state) } : all.state),
        [all.state, covered],
    );
    const asking = all.asking !== undefined || all.command !== undefined;
    return {
        asked: asking ? VEILED : {},
        covered,
        read: covered ? (all.beneath ?? all.read) : all.read,
        state,
        veiled: covered || asking ? VEILED : {},
    };
}

// invariant: a page drawn over another is its blocks alone, laid over the whole window, once it was read; the
// invariant: window draws the page beneath it as the open one meanwhile, in the tree, in the top bar and in the page.
function Over({
    hands,
    read,
}: {
    readonly hands: Parameters<typeof Page>[0]['hands'];
    readonly read: Parameters<typeof Page>[0]['read'];
}): ReactElement | undefined {
    return read.state === 'read' ? (
        <Blocks blocks={read.document.blocks} drawing={{ hands, read: read.at }} />
    ) : undefined;
}

// invariant: the bar's width follows the state, and the shell is told once a line of the engine is drawn.
function useDrawn(
    state: Navigated,
    line: EngineLine,
    shell: Shell,
): RefObject<HTMLDivElement | null> {
    const win = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        win.current?.style.setProperty('--nw', `${state.collapsed ? RAIL : state.width}px`);
    }, [state.collapsed, state.width]);
    useEffect(() => {
        if (line !== WAITING) {
            shell.drawn();
        }
    }, [line, shell]);
    return win;
}

// invariant: the bar with its switch, its tree and its foot, the top bar and the page are each drawn again when what
// invariant: it shows changes and never replaced, so a row keeps its focus, the page its scroll and what is mounted in
// invariant: it; the shell is told once a line of the engine is drawn.
function Within({
    held,
    question,
    shell,
}: {
    readonly held: Desk;
    readonly question: (call: string) => Question | undefined;
    readonly shell: Shell;
}): ReactElement {
    const all = useSyncExternalStore(held.watch, held.held, held.held);
    const { line, pending, told } = all;
    const { asked, covered, read, state, veiled } = useBeneath(all);
    const hands = useMemo(
        () => ({ act: held.make, again: held.again, pending, pick: held.pick }),
        [held, pending],
    );
    const { handling, here, made, making, navigation, tray } = useOperated(held, all);
    const [dragging, drag] = useState(false);
    const win = useDrawn(state, line, shell);
    const top = {
        act: held.act,
        line,
        navigation,
        picked: read,
        sought: shell.sought,
        state,
        tray,
    };
    const paged = { fresh: held.freshen, hands, here, line, making, navigation, read, state };
    const tree = { act: held.act, made, navigation, state, why: handling.why };
    const sheet = { ...all, answer: held.answer, choices: held.choices, plan: held.plan, question };
    return (
        <div className={named(state, dragging)} data-space={state.space} ref={win}>
            <aside className="nav" {...veiled}>
                <div className="nav-top" data-tauri-drag-region />
                <Switch act={held.act} space={state.space} />
                <Tree {...tree} />
                <Foot
                    act={held.act}
                    line={line}
                    state={state}
                    waits={navigation.waiting?.settings ?? 0}
                />
                <Edge act={held.act} drag={drag} state={state} />
            </aside>
            <section className="main" {...veiled}>
                <Top {...top} />
                <Page {...paged} />
            </section>
            <div className="beside" {...asked}>
                {covered ? <Over hands={hands} read={all.read} /> : undefined}
            </div>
            <Confirming {...sheet} />
            <Command command={all.command} run={held.run} />
            <Quitting running={running(all.operations).length} shell={shell} />
            <Told dismiss={held.dismiss} told={told} />
        </div>
    );
}

/** The desktop, drawn from its desk in the window of the app its shell names, which every part says by its name. */
export function Desktop(drawn: {
    readonly held: Desk;
    readonly question: (call: string) => Question | undefined;
    readonly shell: Shell;
}): ReactElement {
    return (
        <Named.Provider value={drawn.shell.app ?? product}>
            <Within {...drawn} />
        </Named.Provider>
    );
}

/**
 * The desktop, opened in the element it is given, over one engine and one shell, with the `question` each call that
 * asks says. A press, a key or a drag of the edge moves the navigation, and what it keeps is handed to the shell at
 * each move. What it begins with no code to await it is begun in the `work` the composition holds.
 */
export function open(
    root: HTMLElement,
    {
        engine,
        shell,
        work,
    }: { readonly engine: Engine; readonly shell: Shell; readonly work: Work },
    question: (call: string) => Question | undefined,
): () => void {
    const held = desk(engine, shell, work);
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
        drawn.render(<Desktop held={held} question={question} shell={shell} />);
    });
    return () => {
        listening.abort();
        held.close();
        drawn.unmount();
    };
}
