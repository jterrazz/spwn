import { timeMachine } from '../../../internal/application/reads/disk.ts';

function backup(): void {
    const [shell, flag, script] = timeMachine.asks[0] ?? [];
    const sample = '/Volumes/Backup Drive/Office Mac/2026-07-08-130000.backup/';
    const source = (script ?? '').replace('/usr/bin/tmutil latestbackup', 'echo "$BACKUP"');
    expect(source).not.toContain('tmutil');
    const date = [
        'convert() {',
        '    [ "$1" = -j ] && [ "$2" = -f ] && [ "$3" = "%Y-%m-%d-%H%M%S" ] || exit 1',
        String.raw`    stamp=$(echo "$4" | sed -E "s/^(.{10})-(..)(..)(..)$/\1 \2:\3:\4/")`,
        '    /bin/date -d "$stamp" "$5"',
        '}',
        source.replace('/bin/date ', 'convert '),
    ].join('\n');
    const run = Bun.spawnSync(
        [shell ?? '', flag ?? '', process.platform === 'darwin' ? source : date],
        {
            cwd: '/',
            env: { BACKUP: sample, TZ: 'Europe/Paris' },
        },
    );
    const output = run.stdout.toString();
    expect([run.exitCode, output]).toStrictEqual([0, '2026-07-08T13:00:00+0200\n']);
    expect(timeMachine.value([{ exit: run.exitCode, output }], new Date(0))).toBe(
        '2026-07-08T11:00:00.000Z',
    );
}

describe('backup', () => {
    test(
        'the shell extracts a backup under a path with spaces and a trailing slash in local time',
        backup,
    );
});
