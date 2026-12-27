import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactElement, ReactNode, RefObject } from 'react';

export type Tab = {
    readonly count?: undefined | { readonly label: string; readonly n: number };
    readonly extension?: boolean;
    readonly icon?: ReactNode;
    readonly id: string;
    readonly label: string;
    readonly title?: string | undefined;
    readonly unset?: boolean;
};

export type Arrow = { readonly icon: ReactNode; readonly label: string };

type Edges = {
    readonly alertl: boolean;
    readonly alertr: boolean;
    readonly end: boolean;
    readonly ovf: boolean;
    readonly start: boolean;
};

type Placed = { readonly width: number; readonly x: number };

const FLAT: Edges = { alertl: false, alertr: false, end: true, ovf: false, start: true };

// value: the open tab's underline sits 8 px inside the tab, on both sides, and slides there in 200 ms.
const INSET = 8;
const SLIDE = { duration: 200, easing: 'cubic-bezier(.23,1,.32,1)' } as const;
// value: an arrow scrolls the bar by 70 % of its width; the open tab scrolls in with 24 px to spare.
const STEP = 0.7;
const SPARE = 24;

function still(): boolean {
    return globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function edgesOf(bar: HTMLElement): Edges {
    const from = bar.scrollLeft;
    const to = from + bar.clientWidth;
    const problems = [...bar.querySelectorAll<HTMLElement>('[role=tab]')].filter(
        (tab) => tab.querySelector('.tn') !== null,
    );
    return {
        alertl: problems.some((tab) => tab.offsetLeft < from),
        alertr: problems.some((tab) => tab.offsetLeft + tab.offsetWidth > to),
        end: to >= bar.scrollWidth - 1,
        ovf: bar.scrollWidth > bar.clientWidth + 1,
        start: from <= 1,
    };
}

function classOf(edges: Edges): string {
    const names = (['ovf', 'start', 'end', 'alertl', 'alertr'] as const).filter(
        (name) => edges[name],
    );
    return ['tabwrap', ...names].join(' ');
}

function inView(bar: HTMLElement, tab: HTMLElement): void {
    const right = tab.offsetLeft + tab.offsetWidth - bar.clientWidth;
    if (right > bar.scrollLeft) {
        bar.scrollLeft = right + SPARE;
    }
    if (tab.offsetLeft < bar.scrollLeft) {
        bar.scrollLeft = tab.offsetLeft - SPARE;
    }
}

function underline(line: HTMLElement, tab: HTMLElement, before: null | Placed): Placed {
    const x = tab.offsetLeft + INSET;
    const width = Math.max(0, tab.offsetWidth - 2 * INSET);
    line.style.transform = `translateX(${x}px)`;
    line.style.width = `${width}px`;
    if (before !== null && before.x !== x && !still()) {
        line.animate(
            [
                { transform: `translateX(${before.x}px)`, width: `${before.width}px` },
                { transform: `translateX(${x}px)`, width: `${width}px` },
            ],
            SLIDE,
        );
    }
    return { width, x };
}

function useEdges(bar: RefObject<HTMLElement | null>): readonly [Edges, () => void] {
    const [edges, setEdges] = useState<Edges>(FLAT);
    const fit = useCallback((): void => {
        if (bar.current !== null) {
            setEdges(edgesOf(bar.current));
        }
    }, [bar]);
    useLayoutEffect(() => {
        const tabs = bar.current;
        if (tabs === null) {
            return;
        }
        const watch = new ResizeObserver(fit);
        watch.observe(tabs);
        return () => {
            watch.disconnect();
        };
    }, [bar, fit]);
    return [edges, fit];
}

// invariant: the underline is placed under the open tab when that tab changes, sliding from where it was, and placed
// invariant: again, without a slide, each time the page's fonts end a load: a tab measured in the fallback face is wider or
// invariant: narrower than in its own, and the line keeps the tab's width, never the first draw's.
function useOpen(
    bar: RefObject<HTMLElement | null>,
    open: string,
    fit: () => void,
): RefObject<HTMLElement | null> {
    const line = useRef<HTMLElement>(null);
    const placed = useRef<null | Placed>(null);
    const place = useCallback(
        (slides: boolean): void => {
            if (bar.current === null || line.current === null) {
                return;
            }
            const selected = bar.current.querySelector<HTMLElement>('[aria-selected=true]');
            if (selected === null) {
                line.current.style.width = '0px';
                placed.current = null;
                return;
            }
            inView(bar.current, selected);
            placed.current = underline(line.current, selected, slides ? placed.current : null);
            fit();
        },
        [bar, fit],
    );
    useLayoutEffect(() => {
        place(true);
    }, [place, open]);
    useEffect(() => {
        const again = (): void => {
            place(false);
        };
        const { fonts } = globalThis.document;
        fonts.addEventListener('loadingdone', again);
        return () => {
            fonts.removeEventListener('loadingdone', again);
        };
    }, [place]);
    return line;
}

function TabButton({
    item,
    move,
    pick,
    selected,
    stop,
}: {
    readonly item: Tab;
    readonly move: (event: KeyboardEvent<HTMLButtonElement>) => void;
    readonly pick: (id: string) => void;
    readonly selected: boolean;
    readonly stop: boolean;
}): ReactElement {
    const names = [
        item.extension === true ? 'tx-ext' : '',
        item.unset === true ? 'unset' : '',
    ].filter(Boolean);
    return (
        <button
            aria-selected={selected}
            className={names.length === 0 ? undefined : names.join(' ')}
            data-tab={item.id}
            onClick={() => {
                pick(item.id);
            }}
            onKeyDown={move}
            role="tab"
            tabIndex={stop ? 0 : -1}
            title={item.title}
            type="button"
        >
            {item.icon}
            <span className="tl">{item.label}</span>
            {item.count === undefined ? null : (
                <>
                    {' '}
                    <span aria-label={item.count.label} className="tn">
                        {item.count.n}
                    </span>
                </>
            )}
        </button>
    );
}

function ArrowButton({
    arrow,
    bar,
    way,
}: {
    readonly arrow: Arrow;
    readonly bar: RefObject<HTMLElement | null>;
    readonly way: -1 | 1;
}): ReactElement {
    const scroll = (): void => {
        const tabs = bar.current;
        tabs?.scrollBy({
            behavior: still() ? 'auto' : 'smooth',
            left: way * tabs.clientWidth * STEP,
        });
    };
    return (
        <button
            aria-label={arrow.label}
            className={way < 0 ? 'tarr l' : 'tarr r'}
            onClick={scroll}
            tabIndex={-1}
            type="button"
        >
            {arrow.icon}
        </button>
    );
}

export function Tabs({
    arrows,
    items,
    label,
    open,
    pick,
}: {
    readonly arrows: { readonly left: Arrow; readonly right: Arrow };
    readonly items: readonly Tab[];
    readonly label: string;
    readonly open: string;
    readonly pick: (id: string) => void;
}): ReactElement {
    const bar = useRef<HTMLElement>(null);
    const [edges, fit] = useEdges(bar);
    const line = useOpen(bar, open, fit);
    const move = (event: KeyboardEvent<HTMLButtonElement>): void => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') {
            return;
        }
        const at = items.findIndex((item) => item.id === open);
        const next = items.at((at + (event.key === 'ArrowRight' ? 1 : -1)) % items.length);
        if (next !== undefined) {
            event.preventDefault();
            bar.current?.querySelector<HTMLElement>(`[data-tab="${CSS.escape(next.id)}"]`)?.focus();
            pick(next.id);
        }
    };
    // invariant: with no tab open, for an address the bar does not list, nothing is underlined and Tab stops at the first.
    const stop = Math.max(
        0,
        items.findIndex((item) => item.id === open),
    );
    const firstExtension = items.findIndex((item) => item.extension === true);
    return (
        <div className={classOf(edges)}>
            <ArrowButton arrow={arrows.left} bar={bar} way={-1} />
            <nav aria-label={label} className="tabs" onScroll={fit} ref={bar} role="tablist">
                {items.map((item, at) => (
                    <TabWithDivider divided={at === firstExtension} key={item.id}>
                        <TabButton
                            item={item}
                            move={move}
                            pick={pick}
                            selected={item.id === open}
                            stop={at === stop}
                        />
                    </TabWithDivider>
                ))}
                <i aria-hidden="true" className="uline" ref={line} />
            </nav>
            <ArrowButton arrow={arrows.right} bar={bar} way={1} />
        </div>
    );
}

function TabWithDivider({
    children,
    divided,
}: {
    readonly children: ReactElement;
    readonly divided: boolean;
}): ReactElement {
    return divided ? (
        <>
            <span aria-hidden="true" className="tdiv" />
            {children}
        </>
    ) : (
        children
    );
}
