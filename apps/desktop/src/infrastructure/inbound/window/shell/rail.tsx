import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react';

const MINIMUM = 256;
const MAXIMUM = 400;
const STEP = 16;

function keyboard(
    folded: boolean,
    fold: (value: boolean) => void,
    width: number,
    resize: (size: number) => void,
) {
    const key = (event: KeyboardEvent) => {
        switch (event.key) {
            case 'Enter':
            case ' ': {
                fold(!folded);
                break;
            }
            case 'ArrowLeft': {
                if (width === MINIMUM) {
                    fold(true);
                } else if (!folded) {
                    resize(width - STEP);
                }
                break;
            }
            case 'ArrowRight': {
                if (folded) {
                    fold(false);
                } else {
                    resize(width + STEP);
                }
                break;
            }
            case 'Home': {
                fold(true);
                break;
            }
            case 'End': {
                resize(MAXIMUM);
                break;
            }
            default: {
                return;
            }
        }
        event.preventDefault();
    };
    return key;
}

function useFrame() {
    const frame = useRef<HTMLDivElement>(null);
    const [limit, setLimit] = useState(MAXIMUM);
    useLayoutEffect(() => {
        const node = frame.current;
        if (!node || typeof ResizeObserver === 'undefined') {
            return;
        }
        const observer = new ResizeObserver(() => {
            setLimit(Math.min(MAXIMUM, Math.max(MINIMUM, node.clientWidth - 520)));
        });
        observer.observe(node);
        return () => {
            observer.disconnect();
        };
    }, []);
    return { frame, limit };
}

function useSize(small: boolean) {
    const { frame, limit } = useFrame();
    const [saved, setWidth] = useState(MINIMUM);
    const width = Math.min(limit, saved);
    const [folded, fold] = useState(() => globalThis.innerWidth < 960);
    useEffect(() => {
        function toggle(event: globalThis.KeyboardEvent) {
            if (
                !small &&
                (event.metaKey || event.ctrlKey) &&
                event.code === 'Backslash' &&
                !event.repeat
            ) {
                event.preventDefault();
                fold((previous) => !previous);
            }
        }
        document.addEventListener('keydown', toggle);
        return () => {
            document.removeEventListener('keydown', toggle);
        };
    }, [small]);
    const drag = useRef<number | undefined>(undefined);
    const collapsed = folded && !small;
    const size = collapsed ? 0 : width;
    const resize = (next: number) => {
        fold(next < MINIMUM / 2);
        if (next >= MINIMUM / 2) {
            setWidth(Math.min(limit, Math.max(MINIMUM, next)));
        }
    };
    const start = (event: PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) {
            return;
        }
        drag.current = event.clientX - size;
        event.currentTarget.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent<HTMLDivElement>) => {
        if (drag.current !== undefined && event.currentTarget.hasPointerCapture(event.pointerId)) {
            resize(Math.round(event.clientX - drag.current));
        }
    };
    const style: CSSProperties & { '--rail': string } = { '--rail': `${String(size)}px` };
    return {
        frame,
        style,
        collapsed,
        folded,
        fold,
        limit,
        size,
        key: keyboard(folded, fold, width, resize),
        start,
        move,
    };
}
export function useRail(small: boolean) {
    const { frame, style, collapsed, folded, fold, limit, size, key, start, move } = useSize(small);
    return {
        frame,
        style,
        collapsed,
        handle: small ? null : (
            <div
                aria-controls="nav"
                aria-label="Sidebar width"
                aria-orientation="vertical"
                aria-valuemax={limit}
                aria-valuemin={0}
                aria-valuenow={size}
                className="rail-edge"
                onDoubleClick={() => {
                    fold(!folded);
                }}
                onKeyDown={key}
                onPointerDown={start}
                onPointerMove={move}
                role="separator"
                tabIndex={0}
                title="Drag to resize · Double-click or press Enter to toggle"
            />
        ),
        toggle: small ? null : (
            <button
                aria-controls="nav"
                aria-expanded={!collapsed}
                aria-label={collapsed ? 'Show sidebar' : 'Hide sidebar'}
                className="rail-switch"
                onClick={() => {
                    fold(!folded);
                }}
                title={collapsed ? String.raw`Show sidebar (⌘\)` : String.raw`Hide sidebar (⌘\)`}
                type="button"
            >
                <svg
                    aria-hidden="true"
                    fill="none"
                    height="16"
                    stroke="currentColor"
                    viewBox="0 0 16 16"
                    width="16"
                >
                    <rect height="11" rx="2" width="13" x="1.5" y="2.5" />
                    <path d="M6 3v10" />
                </svg>
            </button>
        ),
    };
}
