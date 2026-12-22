import type { Part, State } from '../state.ts';

// value: the parts of the page column, each drawn by the same selector on both sides, since the page emits the demo's
// value: class structure; the frame around it is the shell lot's measure.
const HEAD: Part = ['head', '.in > .ph h1', '.in > .ph h1'];

const POST_PARTS: readonly Part[] = [
    HEAD,
    ['section', '.in > .sx', '.in > .sx'],
    ['need', '.sx .row.need', '.sx .row.need'],
    ['need-verb', '.row.need .acts .btn', '.row.need .acts .btn'],
    ['later', '.sx .later', '.sx .later'],
    ['tile', '.sums .stile', '.sums .stile'],
    ['tile-figure', '.stile .fig', '.stile .fig'],
    ['tile-bar', '.stile .sbar', '.stile .sbar'],
    ['device', '.caps .capc', '.caps .capc'],
    ['device-free', '.capc .hd .mono', '.capc .hd .mono'],
    ['device-graph', '.capc .spark', '.capc .spark'],
    ['device-disk', '.capc .room-info', '.capc .room-info'],
    ['device-bar', '.capc .share', '.capc .share'],
    ['device-share', '.capc .share i', '.capc .share i'],
    ['spawn', '.pgrid.spawn .pcard', '.pgrid.spawn .pcard'],
    ['spawn-tile', '.pgrid.spawn .htile', '.pgrid.spawn .htile'],
];

const CALM_PARTS: readonly Part[] = [
    ...POST_PARTS.filter(([name]) => !name.startsWith('need') && name !== 'later'),
    ['calm', '.sx.calm .calmart', '.sx.calm .calmart'],
    ['calm-ghost', '.calmart .ghost', '.calmart .ghost'],
    ['calm-verdict', '.calmart .verdict', '.calmart .verdict'],
];

const HEALTH_PARTS: readonly Part[] = [
    HEAD,
    ['sub', '.in > .ph p', '.in > .ph p'],
    ['legend', '.sx .sxh p', '.sx .sxh p'],
    ['group-head', '.mtx th.gh', '.mtx th.gh'],
    ['kind-head', '.mtx th.kh', '.mtx th.kh'],
    ['check-name', '.mtx td.cn .nbtn', '.mtx td.cn .nbtn'],
    ['matrix-row', '.mtx tbody tr', '.mtx tbody tr'],
    ['cell', '.mtx tbody tr:first-child .mx', '.mtx tbody tr:first-child .mx'],
    ['last-cell', '.mtx tbody tr:last-child .mx', '.mtx tbody tr:last-child .mx'],
];

const RULES_PARTS: readonly Part[] = [
    HEAD,
    ['sub', '.in > .ph p', '.in > .ph p'],
    ['change', '.ph p .lnk', '.ph p .lnk'],
    ['rule', '.rrow', '.rrow'],
    ['rule-last', '.rrow .rl', '.rrow .rl'],
    ['rule-kind', '.rrow .chip', '.rrow .chip'],
    ['rule-switch', '.rrow .swt', '.rrow .swt'],
];

export const STATES: readonly State[] = [
    {
        budget: 110,
        source: 'built',
        decided: [],
        demo: '/overview',
        id: 'command-post',
        lot: 'overview',
        parts: POST_PARTS,
        route: '#/overview',
        widths: [1440, 390],
    },
    {
        budget: 110,
        source: 'built',
        decided: [],
        demo: '/overview?calm=1',
        id: 'calm',
        lot: 'overview',
        parts: CALM_PARTS,
        route: '#/overview?calm=1',
        widths: [1440, 390],
    },
    {
        budget: 80,
        source: 'built',
        decided: [],
        demo: '/overview/health',
        id: 'health',
        lot: 'overview',
        parts: HEALTH_PARTS,
        route: '#/overview/health',
        widths: [1440, 390],
    },
    {
        source: 'built',
        decided: [],
        demo: '/overview/rules',
        id: 'rules',
        lot: 'overview',
        parts: RULES_PARTS,
        route: '#/overview/rules',
        widths: [1440, 390],
    },
];
