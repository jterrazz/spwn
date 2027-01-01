import type { Tab } from '@spwn/components/graphite';
import { Fragment, useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';

import { I } from './controls.tsx';

const icons: Record<string, string> = {
    home: 'house',
    grid: 'layout-grid',
    library: 'library',
    compose: 'file-code',
    overview: 'panels-top-left',
    machinefile: 'file-code',
    machines: 'boxes',
    build: 'file-code',
    extensions: 'blocks',
    gallery: 'gallery-horizontal-end',
    images: 'hard-drive',
};
type Hint = { text: string; x: number; y: number };
type Props = {
    items: readonly Tab[];
    open: string;
    pick: (id: string) => void;
    label: string;
    primary?: boolean;
};

function useFit(
    ref: React.RefObject<HTMLElement | null>,
    { open, signature }: { open: string; signature: string },
    divider: number,
    { show, reveal }: ReturnType<typeof useHint>,
) {
    useLayoutEffect(() => {
        const row = ref.current;
        if (row === null) {
            return;
        }
        const fit = () => {
            // invariant: test natural widths synchronously so a change of font or sidebar size never hides a destination.
            show(undefined);
            for (const mode of ['full', 'extensions', 'compact', 'icons']) {
                if (mode === 'extensions' && divider === -1) {
                    continue;
                }
                row.dataset.density = mode;
                if (row.scrollWidth <= row.clientWidth + 1) {
                    break;
                }
            }
            const active = row.querySelector<HTMLElement>(
                '[aria-current=page],[aria-selected=true]',
            );
            if (active) {
                if (active.offsetLeft < row.scrollLeft) {
                    row.scrollLeft = active.offsetLeft;
                } else if (
                    active.offsetLeft + active.offsetWidth >
                    row.scrollLeft + row.clientWidth
                ) {
                    row.scrollLeft = active.offsetLeft + active.offsetWidth - row.clientWidth;
                }
            }
            const focused = row.querySelector<HTMLButtonElement>('button:focus-visible');
            if (focused) {
                reveal(focused, focused.querySelector('.tl')?.textContent ?? '');
            }
        };
        fit();
        const watcher = new ResizeObserver(fit);
        watcher.observe(row);
        document.fonts.addEventListener('loadingdone', fit);
        return () => {
            watcher.disconnect();
            document.fonts.removeEventListener('loadingdone', fit);
        };
    }, [open, signature, divider, reveal, show]);
}
function useHint(ref: React.RefObject<HTMLElement | null>) {
    const [hint, show] = useState<Hint>();
    const reveal = useCallback((button: HTMLButtonElement, text: string) => {
        if ((button.querySelector<HTMLElement>('.tl')?.offsetWidth ?? 0) > 0) {
            return;
        }
        const r = button.getBoundingClientRect();
        show({
            text,
            x: Math.max(54, Math.min(innerWidth - 54, r.left + r.width / 2)),
            y: r.bottom + 6,
        });
    }, []);
    useLayoutEffect(() => {
        if (!hint) {
            return;
        }
        const clear = () => {
            show(undefined);
        };
        window.addEventListener('scroll', clear, true);
        const outside = (e: Event) => {
            if (!(e.target instanceof Node) || ref.current?.contains(e.target) !== true) {
                clear();
            }
        };
        document.addEventListener('pointerover', outside, true);
        document.addEventListener('focusin', outside, true);
        return () => {
            window.removeEventListener('scroll', clear, true);
            document.removeEventListener('pointerover', outside, true);
            document.removeEventListener('focusin', outside, true);
        };
    }, [hint, ref]);

    return { hint, show, reveal };
}
function Item({
    i,
    item,
    selected,
    primary,
    pick,
    move,
    show,
    reveal,
}: {
    i: number;
    item: Tab;
    selected: number;
    primary: boolean;
    pick: Props['pick'];
    move: (e: KeyboardEvent<HTMLButtonElement>, i: number) => void;
} & Pick<ReturnType<typeof useHint>, 'reveal' | 'show'>) {
    const active = i === selected;
    const label = item.count ? `${item.label}, ${item.count.label}` : item.label;
    return (
        <button
            aria-current={primary && active ? 'page' : undefined}
            aria-label={label}
            aria-selected={primary ? undefined : active}
            className="sp-tab"
            data-extension={item.extension === true || undefined}
            data-tab={item.id}
            onBlur={() => {
                show(undefined);
            }}
            onClick={() => {
                show(undefined);
                pick(item.id);
            }}
            onFocus={(e) => {
                if (e.currentTarget.matches(':focus-visible')) {
                    reveal(e.currentTarget, item.label);
                }
            }}
            onKeyDown={(e) => {
                move(e, i);
            }}
            onPointerEnter={(e) => {
                if (e.pointerType !== 'touch') {
                    reveal(e.currentTarget, item.label);
                }
            }}
            onPointerLeave={() => {
                show(undefined);
            }}
            role={primary ? undefined : 'tab'}
            tabIndex={primary || i === Math.max(0, selected) ? 0 : -1}
            type="button"
        >
            {item.icon ?? <I n={icons[item.id] ?? 'layers'} />}
            <span className="tl">{item.label}</span>
            {item.count && <span className="tn">{item.count.n}</span>}
        </button>
    );
}
export function AdaptiveTabs({ items, open, pick, label, primary = false }: Props) {
    const ref = useRef<HTMLElement>(null);
    const hints = useHint(ref);
    const { hint, show, reveal } = hints;
    const selected = items.findIndex((i) => i.id === open);
    const divider = items.findIndex((i) => i.extension === true);
    const signature = JSON.stringify(items.map((i) => [i.id, i.label, i.count?.n, i.extension]));
    useFit(ref, { open, signature }, divider, hints);
    function move(e: KeyboardEvent<HTMLButtonElement>, i: number) {
        if (e.key === 'Escape') {
            show(undefined);
            return;
        }
        const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
        if (!d || e.metaKey || e.altKey || e.ctrlKey) {
            return;
        }
        e.preventDefault();
        const n = (i + items.length + d) % items.length;
        ref.current?.querySelectorAll('button')[n]?.focus();
        if (!primary && items[n]) {
            pick(items[n].id);
        }
    }
    return (
        <nav
            aria-label={label}
            className={primary ? 'sp-tabs sp-primary' : 'sp-tabs sp-local'}
            ref={ref}
            role={primary ? undefined : 'tablist'}
        >
            {items.map((item, i) => (
                <Fragment key={item.id}>
                    {i === divider && i > 0 && <span aria-hidden className="sp-divider" />}
                    <Item
                        i={i}
                        item={item}
                        move={move}
                        pick={pick}
                        primary={primary}
                        reveal={reveal}
                        selected={selected}
                        show={show}
                    />
                </Fragment>
            ))}
            {hint &&
                createPortal(
                    <span aria-hidden className="sp-tab-tip" style={{ left: hint.x, top: hint.y }}>
                        {hint.text}
                    </span>,
                    document.body,
                )}
        </nav>
    );
}
