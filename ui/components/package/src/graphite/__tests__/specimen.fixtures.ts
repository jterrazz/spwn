// value: UI-SPEC §7, one row of its table per entry, as the page computes it at 1440.
export const TOKENS: readonly (readonly [string, unknown])[] = [
    [
        'surfaces',
        {
            desk: 'rgb(0, 0, 0)',
            s0: 'rgb(10, 10, 10)',
            s1: 'rgb(10, 10, 10)',
            s2: 'rgb(26, 26, 26)',
            s3: 'rgb(38, 38, 38)',
        },
    ],
    [
        'lines',
        {
            edge: 'rgba(255, 255, 255, 0.14)',
            hair: 'rgba(255, 255, 255, 0.08)',
            lit: 'rgba(255, 255, 255, 0.09)',
            strong: 'rgba(255, 255, 255, 0.3)',
        },
    ],
    [
        'text',
        {
            t1: 'rgb(237, 237, 237)',
            t2: 'rgb(161, 161, 161)',
            t3: 'rgb(143, 143, 143)',
            t4: 'rgb(102, 102, 102)',
        },
    ],
    [
        'status',
        {
            bad: 'rgb(255, 97, 102)',
            busy: 'rgb(82, 168, 255)',
            ok: 'rgb(61, 214, 140)',
            warn: 'rgb(255, 178, 36)',
        },
    ],
    [
        'data',
        {
            k1: 'rgb(248, 160, 182)',
            k2: 'rgb(72, 96, 241)',
            k3: 'rgb(21, 156, 143)',
            k4: 'rgb(171, 137, 248)',
            k5: 'rgb(72, 208, 239)',
            k6: 'rgb(187, 49, 182)',
            rest: 'rgb(143, 143, 143)',
        },
    ],
    [
        'accent',
        { acc: 'rgb(237, 237, 237)', onacc: 'rgb(10, 10, 10)', place: 'rgb(133, 119, 255)' },
    ],
    ['fonts', 'Geist "Geist Mono" tabular-nums'],
    [
        'type',
        {
            'f-body': '400 13px/20px Geist',
            'f-fig': '600 28px/32px Geist',
            'f-label': '400 12px/16px Geist',
            'f-mono': '400 12px/16px "Geist Mono"',
            'f-page': '600 24px/32px Geist',
            'f-title': '600 14px/20px Geist',
            'f-verdict': '600 20px/28px Geist',
        },
    ],
    [
        'space',
        {
            gap: '16px',
            gutter: '32px',
            sp1: '4px',
            sp2: '8px',
            sp3: '12px',
            sp4: '16px',
            sp5: '24px',
            sp6: '32px',
            sp7: '48px',
            stack: '32px',
        },
    ],
    [
        'sizes',
        {
            ctl: '32px',
            'ctl-sm': '24px',
            head: '52px',
            'nav-row': '32px',
            pill: '20px',
            row: '44px',
            row2: '56px',
            tab: '40px',
            'tab-h': '36px',
        },
    ],
    [
        'radii',
        { 'r-card': '12px', 'r-ctl': '6px', 'r-pill': '999px', 'r-row': '8px', 'r-tab': '10px' },
    ],
    [
        'curves',
        {
            ease: 'cubic-bezier(0.2, 0, 0, 1)',
            pitch: '0.5s cubic-bezier(0.2, 0.8, 0.2, 1)',
            slide: '0.34s cubic-bezier(0.3, 1.25, 0.5, 1)',
            spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
        },
    ],
];
