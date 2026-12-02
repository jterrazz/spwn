import type { Scope } from './inputs.ts';
import type { Tree } from './tree.ts';

// value: one suite of the gate: the command it runs from the root of a clone, what its key is declared from, and
// whether its passes are reused only after two.
export interface Suite {
    readonly command: readonly string[];
    readonly flaky: boolean;
    readonly id: string;
    readonly scope: Scope;
}

const make = (target: readonly string[]): readonly string[] => ['make', ...target];

const wholeTree: Scope = { kind: 'tree' };

// invariant: the suites with no brick are the merger's gate (`toolkit/t0/merger-t0-gate.sh` of the programme) less its
// `test` and `skeleton`, which `rest-test` and one `brick-test` per brick replace: the same `bun test` of the same
// members, cut by brick; the ones that run real engines, browsers or processes on a clock are flaky.
const treeSuites: readonly Suite[] = [
    { command: make(['lint']), flaky: false, id: 'lint', scope: wholeTree },
    { command: make(['rest-test']), flaky: false, id: 'rest', scope: wholeTree },
    { command: make(['oracle-skeleton']), flaky: false, id: 'oracle-skeleton', scope: wholeTree },
    { command: make(['oracle-check']), flaky: false, id: 'oracle-check', scope: wholeTree },
    {
        command: [
            'corepack',
            'pnpm',
            '--filter',
            '@spwn/desktop',
            'run',
            'test:stories',
            '--no-file-parallelism',
        ],
        flaky: true,
        id: 'stories',
        scope: wholeTree,
    },
    { command: make(['darwin']), flaky: false, id: 'darwin', scope: wholeTree },
    { command: make(['oracle-world']), flaky: true, id: 'oracle-world', scope: wholeTree },
    {
        command: make(['port-layer', 'LAYER=core/kernel']),
        flaky: false,
        id: 'port-layer',
        scope: wholeTree,
    },
    {
        command: make(['port-differential', 'ORACLE=built']),
        flaky: true,
        id: 'port-differential',
        scope: wholeTree,
    },
    { command: make(['port-stories']), flaky: true, id: 'port-stories', scope: wholeTree },
];

// invariant: a brick that holds a test file `bun test` runs has a suite of its own, `make brick-test BRICK=<its
// folder>`, keyed on its folder and the folders of its transitive needs; the tests of a `package/` member are vitest's,
// which `rest-test` runs.
function brickSuites(tree: Tree, bricks: readonly string[]): Suite[] {
    const tested = (brick: string): boolean =>
        [...tree.entries.keys()].some(
            (path) =>
                path.startsWith(`${brick}/`) &&
                path.endsWith('.test.ts') &&
                !path.includes('/package/'),
        );
    return bricks
        .filter(tested)
        .toSorted()
        .map((brick): Suite => ({
            command: make(['brick-test', `BRICK=${brick}`]),
            flaky: false,
            id: `brick/${brick}`,
            scope: { kind: 'brick', path: brick },
        }));
}

// value: every suite of a tree: the suites of its bricks that hold tests, then the suites with no brick.
export function suitesOf(tree: Tree, bricks: readonly string[]): Suite[] {
    return [...brickSuites(tree, bricks), ...treeSuites];
}
