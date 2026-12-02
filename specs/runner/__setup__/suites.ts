// value: the hosts a suite may run on: any Linux bench, a marked Linux guest alone, or the marked macOS guest alone.
export type HostClass = 'linux-any' | 'linux-marked' | 'macos-marked';

// value: one suite of the merger's gate: the command it runs from the root of a clone, where it may run, whether it
// loads a host enough to count as a heavy run on the mini, whether its passes are reused only after two, and the
// seconds it took when it was last measured on bench 4 (8 vCPU), the cost a new store starts from.
export interface Suite {
    readonly class: HostClass;
    readonly command: readonly string[];
    readonly flaky: boolean;
    readonly heavy: boolean;
    readonly id: string;
    readonly seconds: number;
}

const make = (target: readonly string[]): readonly string[] => ['make', ...target];

// invariant: the suites are the merger's gate (`toolkit/t0/merger-t0-gate.sh` and `merger-mac-gate.sh` of the
// programme), one per exit code it writes, each the same command; the ones that run real engines, browsers or
// processes on a clock are flaky, and the ones that held a host near its cores for minutes are heavy.
export const suites: readonly Suite[] = [
    {
        class: 'linux-any',
        command: make(['lint']),
        flaky: false,
        heavy: false,
        id: 'lint',
        seconds: 40,
    },
    {
        class: 'linux-any',
        command: make(['test']),
        flaky: false,
        heavy: true,
        id: 'test',
        seconds: 90,
    },
    {
        class: 'linux-any',
        command: make(['skeleton']),
        flaky: false,
        heavy: true,
        id: 'skeleton',
        seconds: 90,
    },
    {
        class: 'linux-any',
        command: make(['oracle-skeleton']),
        flaky: false,
        heavy: true,
        id: 'oracle-skeleton',
        seconds: 170,
    },
    {
        class: 'linux-any',
        command: make(['oracle-check']),
        flaky: false,
        heavy: true,
        id: 'oracle-check',
        seconds: 170,
    },
    {
        class: 'linux-marked',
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
        heavy: true,
        id: 'stories',
        seconds: 140,
    },
    {
        class: 'linux-any',
        command: make(['darwin']),
        flaky: false,
        heavy: false,
        id: 'darwin',
        seconds: 20,
    },
    {
        class: 'linux-marked',
        command: make(['oracle-world']),
        flaky: true,
        heavy: false,
        id: 'oracle-world',
        seconds: 60,
    },
    {
        class: 'linux-any',
        command: make(['port-layer', 'LAYER=core/kernel']),
        flaky: false,
        heavy: false,
        id: 'port-layer',
        seconds: 40,
    },
    {
        class: 'linux-marked',
        command: make(['port-differential', 'ORACLE=built']),
        flaky: true,
        heavy: false,
        id: 'port-differential',
        seconds: 60,
    },
    {
        class: 'linux-any',
        command: make(['port-stories']),
        flaky: true,
        heavy: true,
        id: 'port-stories',
        seconds: 120,
    },
    {
        class: 'macos-marked',
        command: make(['-k', 'mac']),
        flaky: true,
        heavy: true,
        id: 'mac',
        seconds: 900,
    },
];

export function suiteNamed(id: string): Suite | undefined {
    return suites.find((suite) => suite.id === id);
}
