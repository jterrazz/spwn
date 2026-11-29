import type { Cell, PageDocument, Tone } from '../../../application/page/document.ts';
import { act, badge, marked, plain, pressed, quiet, tile } from './cells.ts';

type Said = readonly [first: string, second: string, third: string, fourth: string, fifth: string];

// value: an agent of the reference: its name, its role, its team, its runtime and its sandbox, then its state.
function agent([name, role, ...rest]: Said, tone: Tone, state: string): readonly Cell[] {
    return [
        marked('agent', name),
        plain(role),
        ...rest.map((word) => quiet(word)),
        badge(tone, state),
    ];
}

/** The page that opens Agent, as the reference draws it, its worlds said as sandboxes. */
export const WORKFORCE: PageDocument = {
    actions: [act('New agent', 'agents.new', 'primary')],
    blocks: [
        {
            action: act('Answer', 'agents.answer:wiki-owner'),
            detail: 'It asks which of two page titles to keep.',
            kind: 'notice',
            title: 'wiki-owner waits for you',
            tone: 'warn',
        },
        {
            kind: 'tiles',
            tiles: [
                tile('Working', '2', 'of 6 agents'),
                tile('Sandboxes', '2', 'running'),
                tile('Waiting on you', '1', 'question'),
            ],
        },
        {
            columns: ['Agent', 'Role', 'Team', 'Runtime', 'Sandbox', 'State'],
            kind: 'table',
            none: 'No agent is listed.',
            rows: [
                agent(['chief', 'Chief', 'core', 'claude-code', 'none'], 'plain', 'Idle'),
                agent(
                    ['machine-guard', 'Guard', 'core', 'claude-code', 'sandbox-1'],
                    'busy',
                    'Working',
                ),
                agent(['store-owner', 'Owner', 'store', 'codex', 'sandbox-2'], 'busy', 'Working'),
                agent(
                    ['wiki-owner', 'Owner', 'knowledge', 'claude-code', 'none'],
                    'warn',
                    'Needs you',
                ),
                agent(['specs-guard', 'Guard', 'knowledge', 'codex', 'none'], 'plain', 'Idle'),
                agent(
                    ['design-owner', 'Owner', 'knowledge', 'claude-code', 'none'],
                    'plain',
                    'Stopped',
                ),
            ],
            title: 'Workforce',
        },
    ],
    says: '6 agents · 3 teams · 2 sandboxes running',
};

// value: a workflow of the reference: its name, its project, its last run, how long it took and the button of its
// value: row, then its state.
function workflow([name, ...rest]: Said, tone: Tone, state: string): readonly Cell[] {
    const press = rest.at(-1) ?? '';
    return [
        marked('flow', name),
        ...rest.slice(0, -1).map((word) => quiet(word)),
        badge(tone, state),
        pressed(press, `workflows.${press.toLowerCase()}:${name}`),
    ];
}

/** The page that opens OS, as the reference draws it. */
export const WORK: PageDocument = {
    blocks: [
        {
            kind: 'tiles',
            tiles: [
                tile('Projects', '2', '1 active'),
                tile('Workflows', '3', '1 running'),
                tile('Library', '4', 'files from 3 sources'),
            ],
        },
        {
            columns: ['Workflow', 'Project', 'Last run', 'Took', 'State', ''],
            ends: [5],
            kind: 'table',
            none: 'No workflow is listed.',
            rows: [
                workflow(['release pass', 'spwn', '12 min ago', '8 min', 'Run'], 'ok', 'Passed'),
                workflow(['docs gate', 'spwn', 'now', '3 min', 'Stop'], 'busy', 'Running'),
                workflow(['weekly retro', 'site', '6 days ago', '21 min', 'Run'], 'bad', 'Failed'),
            ],
            title: 'Workflows',
        },
    ],
    says: '2 projects · 3 workflows · the Library holds 4 files',
};
