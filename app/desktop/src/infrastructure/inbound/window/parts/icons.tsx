import type { ReactElement } from 'react';

const DRAWN = {
    home: <path d="M2.5 7 8 2.5 13.5 7v6.5h-4V10h-3v3.5h-4z" />,
    host: (
        <>
            <rect height="8" rx="1.5" width="12" x="2" y="3" />
            <path d="M6 13.5h4M8 11v2.5" />
        </>
    ),
    sun: (
        <>
            <circle cx="8" cy="8" r="3" />
            <path d="M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3 3l1 1m8 8 1 1M3 13l1-1m8-8 1-1" />
        </>
    ),
    arrows: <path d="M2 5h12m-3-3 3 3-3 3M14 11H2l3-3m-3 3 3 3" />,
    disk: (
        <>
            <ellipse cx="8" cy="4.5" rx="5.5" ry="2" />
            <path d="M2.5 4.5v7c0 1.1 2.5 2 5.5 2s5.5-.9 5.5-2v-7M2.5 8c0 1.1 2.5 2 5.5 2s5.5-.9 5.5-2" />
        </>
    ),
    key: (
        <>
            <circle cx="5.5" cy="10.5" r="2.5" />
            <path d="m7.5 8.5 5-5M10.5 5.5l1.5 1.5" />
        </>
    ),
    ext: (
        <>
            <rect height="4.5" rx="1" width="4.5" x="2.5" y="2.5" />
            <rect height="4.5" rx="1" width="4.5" x="9" y="2.5" />
            <rect height="4.5" rx="1" width="4.5" x="2.5" y="9" />
            <path d="M11.25 9.5v3.5M9.5 11.25H13" />
        </>
    ),
    book: (
        <>
            <path d="M3 3h4a1.5 1.5 0 0 1 1.5 1.5V13A1.5 1.5 0 0 0 7 11.5H3zM13 3H9.5A1.5 1.5 0 0 0 8 4.5" />
            <path d="M8.5 13a1.5 1.5 0 0 1 1.5-1.5h3V3" />
        </>
    ),
    gear: (
        <>
            <circle cx="8" cy="8" r="2" />
            <path d="M8 1.8v1.7M8 12.5v1.7M1.8 8h1.7M12.5 8h1.7M3.6 3.6l1.2 1.2M11.2 11.2l1.2 1.2M12.4 3.6l-1.2 1.2M4.8 11.2l-1.2 1.2" />
        </>
    ),
    search: (
        <>
            <circle cx="7" cy="7" r="4" />
            <path d="m10 10 3.5 3.5" />
        </>
    ),
    back: <path d="M9.5 3.5 5 8l4.5 4.5" />,
    fwd: <path d="M6.5 3.5 11 8l-4.5 4.5" />,
    play: <path d="M5 3.5v9l7-4.5z" />,
    stop: <rect height="8" rx="1.5" width="8" x="4" y="4" />,
    redo: <path d="M12.5 8a4.5 4.5 0 1 1-1.5-3.4M12.5 3v2.5H10" />,
    term: (
        <>
            <rect height="10" rx="1.5" width="12" x="2" y="3" />
            <path d="m5 6.5 2 1.5-2 1.5M8.5 10H11" />
        </>
    ),
    trash: <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.5 8.5h6l.5-8.5" />,
    plus: <path d="M8 3.5v9M3.5 8h9" />,
    cube: <path d="M8 2 13.5 5v6L8 14 2.5 11V5zM2.5 5 8 8l5.5-3M8 8v6" />,
    shapes: (
        <>
            <circle cx="4.8" cy="4.8" r="2.3" />
            <rect height="4.5" rx="1" width="4.5" x="9" y="2.5" />
            <path d="M4.8 9.2 7.3 13.5H2.3z" />
            <rect height="4.5" rx="2.25" width="4.5" x="9" y="9" />
        </>
    ),
    film: (
        <>
            <rect height="10" rx="1.5" width="12" x="2" y="3" />
            <path d="M5 3v10M11 3v10M2 6.3h3M2 9.7h3M11 6.3h3M11 9.7h3" />
        </>
    ),
    code: <path d="m5.5 5-3 3 3 3M10.5 5l3 3-3 3M9 3.5l-2 9" />,
    pen: <path d="m3 13 .7-3 7-7 2.3 2.3-7 7zM9.5 4.2l2.3 2.3" />,
    calc: (
        <>
            <rect height="12" rx="1.5" width="10" x="3" y="2" />
            <path d="M5.5 5h5M5.5 8h.01M8 8h.01M10.5 8h.01M5.5 11h.01M8 11h.01M10.5 11h.01" />
        </>
    ),
    server: (
        <>
            <rect height="4" rx="1" width="11" x="2.500" y="3" />
            <rect height="4" rx="1" width="11" x="2.500" y="9" />
            <path d="M5 5h.01M5 11h.01" />
        </>
    ),
    wrench: (
        <path d="M10.5 2.5a3 3 0 0 0-2.800 4L2.500 11.700 4.300 13.500 9.500 8.300a3 3 0 0 0 4-2.800l-1.800 1.300-1.500-1.500z" />
    ),
    copy: (
        <>
            <rect height="8" rx="1.5" width="8" x="5.5" y="5.5" />
            <path d="M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2" />
        </>
    ),
    pulse: <path d="M1.5 8.5h3l1.5-4 3 8 1.5-4h4" />,
    chev: <path d="m6 4 4 4-4 4" />,
    down: <path d="m4 6 4 4 4-4" />,
    menu: <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" />,
    x: <path d="m4 4 8 8M12 4l-8 8" />,
    check: <path d="m3.5 8.5 3 3 6-7" />,
    lock: (
        <>
            <rect height="7" rx="1.5" width="10" x="3" y="7" />
            <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
        </>
    ),
    globe: (
        <>
            <circle cx="8" cy="8" r="5.5" />
            <path d="M2.5 8h11M8 2.5c1.6 1.7 2.4 3.5 2.4 5.5S9.6 11.8 8 13.5C6.4 11.8 5.6 10 5.6 8S6.4 4.2 8 2.5" />
        </>
    ),
    moon: <path d="M13 9.5A5.5 5.5 0 0 1 6.5 3 5.5 5.5 0 1 0 13 9.5z" />,
    net: (
        <>
            <circle cx="8" cy="3.5" r="1.5" />
            <circle cx="3.5" cy="12" r="1.5" />
            <circle cx="12.5" cy="12" r="1.5" />
            <path d="M8 5v3m0 0-3.5 2.7M8 8l3.5 2.7" />
        </>
    ),
    save: (
        <>
            <path d="M3 3h8l2 2v8H3z" />
            <path d="M5.5 3v3h4V3M5 13V9h6v4" />
        </>
    ),
    headset: (
        <>
            <path d="M3 10V8a5 5 0 0 1 10 0v2" />
            <rect height="4" rx="1" width="2.5" x="2.5" y="9.5" />
            <rect height="4" rx="1" width="2.5" x="11" y="9.5" />
            <path d="M12.25 13.5c0 .9-1.5 1.5-3.25 1.5" />
        </>
    ),
    telescope: (
        <>
            <path d="m2.5 9.5 9-4.5 1.5 3-9 4.5z" />
            <path d="m11.5 5 1-.5 1.5 3-1 .5M7 11l-1.5 3.5M8 10.5l1.5 3.5" />
        </>
    ),
    chart: (
        <>
            <path d="M2.5 13.5h11" />
            <rect height="4" rx=".5" width="2" x="3.5" y="8" />
            <rect height="7" rx=".5" width="2" x="7" y="5" />
            <rect height="9.5" rx=".5" width="2" x="10.5" y="2.5" />
        </>
    ),
    scale: (
        <path d="M8 2.5v11M5 13.5h6M3 4.5h10M1.5 8.5 3 4.5l1.5 4M11.5 8.5 13 4.5l1.5 4M1.5 8.5a1.5 1.5 0 0 0 3 0M11.5 8.5a1.5 1.5 0 0 0 3 0" />
    ),
    usersearch: (
        <>
            <circle cx="6" cy="5" r="2.5" />
            <path d="M1.5 13.5c.4-2.4 2.2-4 4.5-4" />
            <circle cx="11" cy="10.5" r="2" />
            <path d="m12.5 12 1.5 1.5" />
        </>
    ),
    bug: (
        <>
            <rect height="8.5" rx="3" width="6" x="5" y="5" />
            <path d="M6 5V4a2 2 0 0 1 4 0v1M5 8H2.5M13.5 8H11M5 11.5l-2 1M11 11.5l2 1M5 6 3 4.5M11 6l2-1.5M8 7.5v6" />
        </>
    ),
    servercog: (
        <>
            <rect height="4" rx="1" width="11" x="2.5" y="2.5" />
            <path d="M5 4.5h.01M2.5 9h4M2.5 12h4" />
            <circle cx="11" cy="11" r="1.5" />
            <path d="M11 8v1M11 13v1M8 11h1M13 11h1" />
        </>
    ),
    mem: (
        <>
            <rect height="9" rx="1.5" width="9" x="3.5" y="3.5" />
            <path d="M6 1.5v2M10 1.5v2M6 12.5v2M10 12.5v2M1.5 6h2M1.5 10h2M12.5 6h2M12.5 10h2" />
        </>
    ),
    vmmac: (
        <>
            <rect height="10" rx="2" width="12" x="2" y="3" />
            <path d="M4.5 5.5h.01M6.5 5.5h.01M8.5 5.5h.01" />
        </>
    ),
    vmlin: (
        <>
            <rect height="10" rx="2" width="12" x="2" y="3" />
            <path d="m4.5 7 2 1.5-2 1.5M8 10.5h3" />
        </>
    ),
    file: <path d="M4 1.5h5l3 3v10H4zM9 1.5v3h3" />,
    stack: <path d="M8 2 14 5 8 8 2 5zM2 8l6 3 6-3M2 11l6 3 6-3" />,
    machine: (
        <>
            <rect height="8.5" rx="2" width="13" x="1.5" y="3" />
            <path d="M6 14h4M8 11.5V14" />
        </>
    ),
    dots9: (
        <path d="M3.5 3.05a.45.45 0 1 1 0 .9.45.45 0 0 1 0-.9zM8 3.05a.45.45 0 1 1 0 .9.45.45 0 0 1 0-.9zM12.5 3.05a.45.45 0 1 1 0 .9.45.45 0 0 1 0-.9zM3.5 7.55a.45.45 0 1 1 0 .9.45.45 0 0 1 0-.9zM8 7.55a.45.45 0 1 1 0 .9.45.45 0 0 1 0-.9zM12.5 7.55a.45.45 0 1 1 0 .9.45.45 0 0 1 0-.9zM3.5 12.05a.45.45 0 1 1 0 .9.45.45 0 0 1 0-.9zM8 12.05a.45.45 0 1 1 0 .9.45.45 0 0 1 0-.9zM12.5 12.05a.45.45 0 1 1 0 .9.45.45 0 0 1 0-.9z" />
    ),
    agent: (
        <path d="M8 7.1a.9.9 0 1 1 0 1.8.9.9 0 0 1 0-1.8zM8 5.4a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2z" />
    ),
    mspace: (
        <path d="M5 2.5h6A2.5 2.5 0 0 1 13.5 5v6a2.5 2.5 0 0 1-2.5 2.5H5A2.5 2.5 0 0 1 2.5 11V5A2.5 2.5 0 0 1 5 2.5z" />
    ),
} satisfies Record<string, ReactElement>;

export type IconName = keyof typeof DRAWN;

export function Icon({ name }: { readonly name: IconName }): ReactElement {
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
            {DRAWN[name]}
        </svg>
    );
}

const EXTENSION_ICONS: Readonly<Record<string, IconName>> = {
    sun: 'sun',
    arrows: 'arrows',
    database: 'disk',
    layers: 'stack',
    cube: 'cube',
    disk: 'disk',
    key: 'key',
    lock: 'lock',
    moon: 'moon',
    net: 'net',
    pulse: 'pulse',
    save: 'save',
    server: 'server',
};

export const extensionIcon = (name: string | undefined): IconName | undefined =>
    name === undefined ? undefined : EXTENSION_ICONS[name];
