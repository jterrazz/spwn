import { timeMachine } from '../../../internal/application/reads/disk.ts';

function backup(sample: string, zone: string, local: string, instant: string): void {
    // Given - a backup path from a Mac whose time zone may differ from the reading process
    const [shell, flag, script] = timeMachine.asks[0] ?? [];
    const source = (script ?? '').replace('/usr/bin/tmutil latestbackup', 'echo "$BACKUP"');
    expect(source).not.toContain('tmutil');
    const date = [
        'convert() {',
        '    [ "$1" = -j ] && [ "$2" = -f ] && [ "$3" = "%Y-%m-%d-%H%M%S" ] || exit 1',
        String.raw`    stamp=$(echo "$4" | sed -E "s/^(.{10})-(..)(..)(..)$/\1 \2:\3:\4/")`,
        `    export TZ="\${TZ-$MAC_ZONE}"`,
        process.platform === 'darwin' ? '    /bin/date "$@"' : '    /bin/date -d "$stamp" "$5"',
        '}',
        source.replace('/bin/date ', 'convert '),
    ].join('\n');

    // When - read the path from three different process zones
    const results = ['UTC', 'Europe/Paris', 'America/New_York'].map((processZone) => {
        const run = Bun.spawnSync([shell ?? '', flag ?? '', date], {
            cwd: '/',
            env: { BACKUP: sample, TZ: processZone, MAC_ZONE: zone },
        });
        const output = run.stdout.toString();
        const taken = timeMachine.value([{ exit: run.exitCode ?? -1, output }], new Date(0));
        return [run.exitCode, output, taken];
    });
    const expected = [0, `${local}\n`, instant];

    // Then - all three processes return the same local timestamp and instant
    expect(results).toStrictEqual([expected, expected, expected]);
}

describe('backup', () => {
    const winter = '/2026-12-16-102508.backup/2026-12-16-102508.backup';
    const summer = '/Volumes/Backup Drive/Office Mac/2026-07-08-130000.backup/';

    test.each([
        [winter, 'UTC', '2026-12-16T10:25:08+0000', '2026-12-16T10:25:08.000Z'],
        [winter, 'Europe/Paris', '2026-12-16T10:25:08+0100', '2026-12-16T09:25:08.000Z'],
        [winter, 'America/New_York', '2026-12-16T10:25:08-0500', '2026-12-16T15:25:08.000Z'],
        [summer, 'America/New_York', '2026-07-08T13:00:00-0400', '2026-07-08T17:00:00.000Z'],
        [summer, 'Europe/Paris', '2026-07-08T13:00:00+0200', '2026-07-08T11:00:00.000Z'],
    ])('%s on a Mac in %s keeps its instant across process zones', backup);
});
