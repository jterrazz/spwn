import type { Cell, PageDocument, Tone } from '../../../application/page/document.ts';
import { ago, badge, call, count, marked, plain, pressed, quiet, tile } from './cells.ts';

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
    actions: [call('New agent', 'agents.create', { weight: 'primary' })],
    blocks: [
        {
            action: call('Answer', 'agents.talk', { target: 'wiki-owner' }),
            detail: 'It asks which of two page titles to keep.',
            kind: 'notice',
            title: 'wiki-owner waits for you',
            tone: 'warn',
        },
        {
            kind: 'tiles',
            tiles: [
                tile('Working', count(2, { of: 6, things: 'agents' })),
                tile('Sandboxes', count(2, { note: 'running' })),
                tile('Waiting on you', count(1, { things: 'question' })),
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
    none: 'An agent appears here as soon as one is made.',
    says: '6 agents · 3 teams · 2 sandboxes running',
};

type Run = {
    readonly ended: number;
    readonly name: string;
    readonly project: string;
    readonly took: number;
};

// value: a workflow of the reference: its name, its project, how many minutes ago it last ran and how many seconds
// value: it took, then its state and the call of its row: one that runs is stopped, any other is run.
function workflow(run: Run, tone: Tone, state: string): readonly Cell[] {
    const running = tone === 'busy';
    return [
        marked('flow', run.name),
        quiet(run.project),
        { at: ago(run.ended), kind: 'instant' },
        { kind: 'duration', seconds: run.took },
        badge(tone, state),
        pressed(
            running
                ? call('Stop', 'workflows.stop', {
                      asks: {
                          detail: 'What it was doing is left where it stopped, and the run is kept in its history.',
                          kind: 'yes',
                          label: 'Stop the run',
                          title: `Stop ${run.name}?`,
                      },
                      target: run.name,
                  })
                : call('Run', 'workflows.run', { target: run.name }),
        ),
    ];
}

const DAY = 1440;

/** The page that opens OS, as the reference draws it. */
export const WORK: PageDocument = {
    blocks: [
        {
            kind: 'tiles',
            tiles: [
                tile('Projects', count(2, { note: '1 active' })),
                tile('Workflows', count(3, { note: '1 running' })),
                tile('Library', count(4, { note: 'from 3 sources', things: 'files' })),
            ],
        },
        {
            columns: ['Workflow', 'Project', 'Last run', 'Took', 'State', ''],
            kind: 'table',
            none: 'No workflow is listed.',
            rows: [
                workflow(
                    { ended: 12, name: 'release pass', project: 'spwn', took: 480 },
                    'ok',
                    'Passed',
                ),
                workflow(
                    { ended: 0, name: 'docs gate', project: 'spwn', took: 180 },
                    'busy',
                    'Running',
                ),
                workflow(
                    { ended: 6 * DAY, name: 'weekly retro', project: 'site', took: 1260 },
                    'bad',
                    'Failed',
                ),
            ],
            title: 'Workflows',
        },
    ],
    none: 'A project appears here as soon as one is made.',
    says: '2 projects · 3 workflows · the Library holds 4 files',
};
