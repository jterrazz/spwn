import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { renewed } from '../../../internal/infrastructure/own/hostkeys.ts';

const imageFiles = {
    ssh_host_dsa_key: 'of the image\n',
    'ssh_host_dsa_key.pub': 'of the image\n',
    ssh_host_ed25519_key: 'of the image\n',
    'ssh_host_ed25519_key-cert.pub': 'of a person\n',
    'ssh_host_ed25519_key.pub': 'of the image\n',
    sshd_config: 'kept\n',
};
const makesAside = ['ssh-keygen -A -f .spwn', 'sync ', 'of the image'];

const folders: string[] = [];

afterAll(() => {
    for (const folder of folders) {
        rmSync(folder, { force: true, recursive: true });
    }
});

// value: the programs the script asks that are of a guest alone, each writing what it was asked in `asked`: a ssh-keygen
// that makes the types given, then ends as said, a sync that tells whose key sshd would serve at that time, a systemctl
// that holds the unit given, and a kill.
type Programs = { readonly exit?: number; readonly types?: string; readonly unit?: string };

function doubles(at: string, { exit = 0, types = 'rsa ed25519', unit = 'none' }: Programs): void {
    const lines = {
        'ssh-keygen': `for one in ${types}; do
echo "private $one" > "$3/etc/ssh/ssh_host_\${one}_key"; echo "ssh-$one new" > "$3/etc/ssh/ssh_host_\${one}_key.pub"
done
exit ${String(exit)}`,
        kill: '',
        sync: `/bin/cat ssh_host_ed25519_key >> '${at}/asked'`,
        systemctl: `[ "$1" != show ] || [ "$5" != ${unit} ] || echo loaded`,
    };
    for (const [name, does] of Object.entries(lines)) {
        const told = `#!/bin/sh\necho "${name} $*" >> '${at}/asked'\n${does}\n`;
        writeFileSync(join(at, name), told, { mode: 0o755 });
    }
}

// value: the script run by the shell of this machine on a folder that stands for /etc/ssh and holds the keys of an
// image, a certificate and what a cut run left, what it exited with, what it asked, and what each file then holds.
function made(
    programs: Programs,
    runs: 'nothing' | 'sshd' | 'systemd' = 'nothing',
): { readonly asked: readonly string[]; readonly exit: null | number; readonly files: unknown } {
    const at = mkdtempSync(join(tmpdir(), 'spwn-hostkeys-'));
    folders.push(at);
    doubles(at, programs);
    const ssh = join(at, 'ssh');
    mkdirSync(join(ssh, '.spwn', 'half'), { recursive: true });
    for (const [name, text] of Object.entries(imageFiles)) {
        writeFileSync(join(ssh, name), text);
    }
    if (runs === 'systemd') {
        mkdirSync(join(at, 'system'));
    }
    writeFileSync(join(at, 'sshd.pid'), runs === 'sshd' ? '4321\n' : '');
    const script = (renewed.command.args?.[1] ?? '')
        .replaceAll('/etc/ssh && /bin/rm', `'${ssh}' && /bin/rm`)
        .replaceAll('/run/systemd/system', join(at, 'system'))
        .replaceAll('/run/sshd.pid', join(at, 'sshd.pid'))
        .replaceAll('/usr/bin/ssh-keygen', join(at, 'ssh-keygen'))
        .replaceAll('/bin/sync', join(at, 'sync'))
        .replaceAll('systemctl ', `${join(at, 'systemctl')} `)
        .replaceAll('kill ', `${join(at, 'kill')} `);
    const { status } = spawnSync('/bin/sh', ['-c', script], { encoding: 'utf8' });
    const files = readdirSync(ssh).map((name) => [
        name,
        name === '.spwn' ? 'a folder' : readFileSync(join(ssh, name), 'utf8'),
    ]);
    const asked = readFileSync(join(at, 'asked'), 'utf8').trimEnd().split('\n');
    return { asked, exit: status, files: Object.fromEntries(files) };
}

describe('renewed', () => {
    test('the lines that make the keys replace every key of the image by a new one, and leave the rest', () => {
        // Given - a folder of sshd with the keys of an image, one of a type no longer made, a certificate, and a run cut before
        // When - the lines run there
        const ran = made({});

        // Then - the new ones were on the disk while the former were still served; the old type is gone, nothing else
        expect(ran).toStrictEqual({
            asked: makesAside,
            exit: 0,
            files: {
                ssh_host_ed25519_key: 'private ed25519\n',
                'ssh_host_ed25519_key-cert.pub': 'of a person\n',
                'ssh_host_ed25519_key.pub': 'ssh-ed25519 new\n',
                ssh_host_rsa_key: 'private rsa\n',
                'ssh_host_rsa_key.pub': 'ssh-rsa new\n',
                sshd_config: 'kept\n',
            },
        });
    });

    test.each([
        ['ssh-keygen fails', { exit: 1 }],
        ['no ed25519 key is made', { types: 'rsa' }],
    ])(
        'the lines that make the keys say so when %s, and the keys of the image are all there',
        (_what, programs) => {
            // Given - a folder of sshd with the keys of an image, and such a ssh-keygen
            // When - the lines run there
            const ran = made(programs, 'systemd');

            // Then - a failure, nothing replaced, and no sshd started again
            expect(ran).toStrictEqual({
                asked: [makesAside[0] ?? ''],
                exit: 1,
                files: { '.spwn': 'a folder', ...imageFiles },
            });
        },
    );

    test.each(['ssh.service', 'sshd.service'])(
        'a sshd that systemd runs as %s is started again once the keys are in place',
        (unit) => {
            // Given - a guest whose systemd holds that unit alone
            // When - the lines run there
            const { asked, exit } = made({ unit }, 'systemd');

            // Then - that one was started again, if it ran, and last
            expect([exit, asked.at(-1)]).toStrictEqual([0, `systemctl try-restart ${unit}`]);
        },
    );

    test('a sshd that runs with no systemd is told to read its files again', () => {
        // Given - a guest with no systemd, whose sshd wrote its pid
        // When - the lines run there
        const { asked, exit } = made({}, 'sshd');

        // Then - it was told so, last
        expect([exit, asked]).toStrictEqual([0, [...makesAside, 'kill -HUP 4321']]);
    });
});
