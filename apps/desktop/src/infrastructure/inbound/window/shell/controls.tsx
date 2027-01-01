import React, { useLayoutEffect, useRef } from 'react';

import type { Follow } from '../../../../application/fleet/read.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import type { Route } from '../../../../application/routes/route.ts';
import { Mark, shapes } from '../ui/marks.tsx';
import { icons } from './art.ts';
import { usePage, useRead } from './context.tsx';

export const symbol: Record<string, string> = {
    accounts: 'user',
    usage: 'activity',
    network: 'plug',
    servers: 'server',
    storage: 'hard-drive',
    awake: 'moon',
    automations: 'clock',
    machinefile: 'file-code',
    overview: 'layout-grid',
    machines: 'boxes',
};
type Link = Exclude<Route['page'], 'extension' | 'machine' | 'machinefile'>;
export function route(page: Link): Route {
    switch (page) {
        case 'build':
        case 'overview':
        case 'library':
        case 'journal':
        case 'machines': {
            return { page, query: {} };
        }
        default: {
            return { page };
        }
    }
}
export const place = (machine: string, tab = 'overview'): Route => ({
    page: 'machine',
    machine,
    tab,
});
export function useValue<T>(f: Follow<T>) {
    const read = useRead(f);
    return read.kind === 'read' ? servedOf<T>(read.value) : undefined;
}
/** A dialog open for as long as it is drawn. */
export function useModal() {
    const dialog = useRef<HTMLDialogElement>(null);
    // invariant: it closes while it is still in the page, which gives the focus back to the button it was opened from.
    useLayoutEffect(() => {
        const element = dialog.current;
        element?.showModal();
        return () => {
            element?.close();
        };
    }, []);
    return dialog;
}
export const value = (n: number | undefined, unit = '') =>
    n === undefined ? '—' : Number(n.toFixed(1)) + unit;
function isMark(n: string): n is keyof typeof shapes {
    return Object.hasOwn(shapes, n);
}

export function I({ n }: { n: string }) {
    if (isMark(n)) {
        return <Mark name={n} />;
    }
    return (
        <span
            aria-hidden
            className="st-i"
            style={{
                maskImage: `url(${JSON.stringify((icons as Record<string, string>)[n] ?? icons.box)})`,
            }}
        />
    );
}
export function Btn({
    i,
    to,
    children,
    cls = '',
    ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
    cls?: string;
    i?: string;
    to?: Link | Route;
}) {
    const { open } = usePage();
    return (
        <button
            className={`st-btn ${cls}`}
            onClick={
                to === undefined
                    ? undefined
                    : () => {
                          open(typeof to === 'string' ? route(to) : to);
                      }
            }
            type="button"
            {...props}
        >
            {i !== undefined && <I n={i} />}
            {children}
        </button>
    );
}
export function Title({
    small,
    title,
    children,
}: {
    small: string;
    title: string;
    children: React.ReactNode;
}) {
    return (
        <div className="st-row st-title">
            <div className="st-grow">
                <span className="st-label">{small}</span>
                <h1 tabIndex={-1}>{title}</h1>
            </div>
            {children}
        </div>
    );
}
