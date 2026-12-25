import { useEffect, useRef } from 'react';
import type { ReactElement, RefObject } from 'react';

import { Icon } from '../parts/icons.tsx';
import { stepped, useFallen } from './focus.ts';
import type { MenuItem } from './items.ts';

// value: the width of a ⋯ menu, which it opens right-aligned under its trigger.
export const MENU_WIDTH = 240;

const raised = (): boolean => document.querySelector('.over') === null;

function keyed(
    event: Pick<KeyboardEvent, 'key' | 'preventDefault' | 'shiftKey'>,
    menu: RefObject<HTMLDivElement | null>,
    close: () => void,
): void {
    if (event.key === 'Escape') {
        event.preventDefault();
        close();
        return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Tab'].includes(event.key)) {
        return;
    }
    event.preventDefault();
    const open = [...(menu.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])];
    stepped(open, event.key === 'ArrowUp' || (event.key === 'Tab' && event.shiftKey));
}

function label(item: MenuItem) {
    return item.doing.kind === 'unavailable' ? (
        <span>
            {item.label}
            <small>{item.doing.reason}</small>
        </span>
    ) : (
        item.label
    );
}

function Item({
    choose,
    item,
}: {
    readonly choose: (item: MenuItem) => void;
    readonly item: MenuItem;
}): ReactElement {
    return (
        <div style={{ display: 'contents' }}>
            {item.parted === true ? <div className="sepr" /> : null}
            <button
                className={item.danger === true ? 'dng' : undefined}
                disabled={item.disabled === true || item.doing.kind === 'unavailable'}
                onClick={() => {
                    choose(item);
                }}
                role="menuitem"
                title={item.doing.kind === 'unavailable' ? item.doing.reason : undefined}
                type="button"
            >
                <Icon name={item.icon} />
                {label(item)}
            </button>
        </div>
    );
}

// invariant: the ⋯ menu takes the focus on its first open item, or itself with none; arrows and Tab cycle its open items; Escape or a press
// invariant: outside closes it.
export function Menu({
    choose,
    close,
    items,
    name,
    x,
    y,
}: {
    readonly choose: (item: MenuItem) => void;
    readonly close: () => void;
    readonly items: readonly MenuItem[];
    readonly name: string;
    readonly x: number;
    readonly y: number;
}): ReactElement {
    const menu = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const open = menu.current?.querySelector<HTMLElement>('button:not(:disabled)');
        (open ?? menu.current)?.focus();
    }, []);
    useFallen(
        menu,
        (event) => {
            keyed(event, menu, close);
        },
        raised,
    );
    return (
        <>
            <div className="menubg" onClick={close} />
            <div
                aria-label={`More actions for ${name}`}
                className="mmenu enter"
                onKeyDown={(event) => {
                    keyed(event, menu, close);
                }}
                ref={menu}
                role="menu"
                style={{ left: x, top: y }}
                tabIndex={-1}
            >
                {items.map((item) => (
                    <Item choose={choose} item={item} key={item.label} />
                ))}
            </div>
        </>
    );
}
