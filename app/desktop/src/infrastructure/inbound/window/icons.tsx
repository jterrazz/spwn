import type { Icon as PageIcon } from '@spwn/core/extension/display';
import type { ReactElement } from 'react';

const DOTS = [3.5, 8, 12.5];

// value: the icons of the frame, each one path drawn in a 16 px box with a 1.4 px stroke.
const PATHS: Readonly<Record<string, string>> = {
    agent: 'M8 2.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 13.5c.5-2.5 2.5-4 5-4s4.5 1.5 5 4',
    'agent-space':
        'M8 7.1a.9.9 0 1 1 0 1.8.9.9 0 0 1 0-1.8zM8 5.4a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2z',
    arrows: 'M2 5.5h9.5M9 3l2.5 2.5L9 8M14 10.5H4.5M7 8l-2.5 2.5L7 13',
    back: 'M10 3L5 8l5 5',
    bad: 'M8 2l6.5 11.5h-13zM8 6.5v3M8 11.6v.2',
    book: 'M3 2.5h8.5A1.5 1.5 0 0 1 13 4v9.5H4.5A1.5 1.5 0 0 1 3 12zM3 12a1.5 1.5 0 0 1 1.5-1.5H13',
    box: 'M2.5 5L8 2.5 13.5 5v6L8 13.5 2.5 11zM2.5 5L8 7.5 13.5 5M8 7.5v6',
    shapes: 'M2.5 2.5h6v6h-6zM10.5 7.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6z',
    disk: 'M3 4.5c0-1.1 2.2-2 5-2s5 .9 5 2v7c0 1.1-2.2 2-5 2s-5-.9-5-2zM3 4.5c0 1.1 2.2 2 5 2s5-.9 5-2M3 8c0 1.1 2.2 2 5 2s5-.9 5-2',
    down: 'M3 6l5 5 5-5',
    file: 'M4 1.5h5l3 3v10H4zM9 1.5v3h3',
    find: 'M7 2.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zM10.4 10.4l3.1 3.1',
    flow: 'M2 3h4v3H2zM10 10h4v3h-4zM6 4.5h3.5a2 2 0 0 1 2 2V10',
    folder: 'M1.5 4H6l1.5 1.5h7V13h-13z',
    forward: 'M6 3l5 5-5 5',
    grid: 'M2.5 2.5h4.5v4.5H2.5zM9 2.5h4.5v4.5H9zM2.5 9h4.5v4.5H2.5zM9 9h4.5v4.5H9z',
    image: 'M8 1.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM8 6.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z',
    inbox: 'M2 9l1.5-6h9L14 9v4.5H2zM2 9h3.5l1 1.5h3l1-1.5H14',
    key: 'M10.5 2.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM8.4 7.6l-5.9 5.9M4.5 11.5L6 13',
    layers: 'M8 2l6 3-6 3-6-3zM2 8l6 3 6-3M2 11l6 3 6-3',
    library: 'M3.5 2.5v11M7 2.5v11M10 3.5l3 9.5',
    link: 'M6.5 9.5l3-3M7 4.5l1-1A2.5 2.5 0 0 1 11.5 7l-1 1M9 11.5l-1 1A2.5 2.5 0 0 1 4.5 9l1-1',
    mac: 'M3.5 3.5h9V10h-9zM1.5 12.5h13',
    'machine-space':
        'M5 2.5h6A2.5 2.5 0 0 1 13.5 5v6a2.5 2.5 0 0 1-2.5 2.5H5A2.5 2.5 0 0 1 2.5 11V5A2.5 2.5 0 0 1 5 2.5z',
    'os-space': DOTS.flatMap((y) =>
        DOTS.map((x) => `M${x} ${y - 0.45}a.45.45 0 1 1 0 .9.45.45 0 0 1 0-.9z`),
    ).join(''),
    pack: 'M2.5 5.5h11v8h-11zM5.5 5.5v-2h5v2M2.5 9h11',
    phone: 'M5 1.5h6v13H5zM7.2 12.5h1.6',
    plugin: 'M6 2v3M10 2v3M4 5h8v3a4 4 0 0 1-8 0zM8 12v2.5',
    pulse: 'M1.5 8.5h3L6 4l3 8 1.5-3.5h4',
    server: 'M2.5 2.5h11v4.5h-11zM2.5 9h11v4.5h-11zM5 4.75h.01M5 11.25h.01',
    sliders:
        'M2 4.5h7M12 4.5h2M2 11.5h2M7 11.5h7M10.5 3a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zM5.5 10a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z',
    specs: 'M2.5 4l1.2 1.2L5.8 3M2.5 10l1.2 1.2L5.8 9M8 4.5h5.5M8 10.5h5.5',
    sun: 'M8 5.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM8 1.5V3M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1',
    template: 'M2.5 2.5h11v11h-11zM2.5 6h11M6.5 6v7.5',
    team: 'M6 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM1.5 13c.4-2.2 2.2-3.5 4.5-3.5s4.1 1.3 4.5 3.5M11 3.5a1.8 1.8 0 1 1 0 3.6M12 9.8c1.4.4 2.3 1.5 2.5 3.2',
    globe: 'M8 1.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM1.5 8h13M8 1.5c2 2 2.6 4.2 2.6 6.5S10 12.5 8 14.5C6 12.5 5.4 10.3 5.4 8S6 3.5 8 1.5z',
};

// invariant: every icon a page may declare, of the kernel's closed list, is drawn by one mark of the frame; a list
// invariant: that grows fails the type check here until its new icon is drawn.
const PAGE_ICONS: Readonly<Record<PageIcon, keyof typeof PATHS>> = {
    arrows: 'arrows',
    checklist: 'specs',
    database: 'disk',
    grid: 'grid',
    key: 'key',
    layers: 'layers',
    link: 'link',
    plug: 'plugin',
    pulse: 'pulse',
    server: 'server',
    shapes: 'shapes',
    sun: 'sun',
};

function declared(name: string): name is PageIcon {
    return Object.hasOwn(PAGE_ICONS, name);
}

function drawn(name: string): string | undefined {
    return declared(name) ? PATHS[PAGE_ICONS[name]] : PATHS[name];
}

/** An icon of the frame, or of a page by the icon it declares; a name that is none draws the grid. */
export function Icon({ name }: { readonly name: string }): ReactElement {
    return (
        <svg
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.4"
            viewBox="0 0 16 16"
        >
            <path d={drawn(name) ?? PATHS.grid ?? ''} />
        </svg>
    );
}
