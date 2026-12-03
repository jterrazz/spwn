import { lead } from '../../../composition.ts';

// value: an owner's own ssh configuration as he keeps it: a host of his, a `Host *` of his, a comment, a blank line,
// and no end of line after his last line.
const hisConfig =
    '# mine\nHost build-box\n  HostName 10.0.0.9\n\nHost *\n  ForwardAgent yes\n  IdentityFile ~/.ssh/id_ed25519';

const body = 'Include "/Users/him/.local/state/spwn-next/ssh/config"';

describe('lead', () => {
    test.each([
        ['his file', hisConfig],
        ['his file, ended', `${hisConfig}\n`],
        ['his file, empty', ''],
        ['his file, CRLF lines', hisConfig.replaceAll('\n', '\r\n')],
    ])('testTheOwnersSSHConfigurationKeepsEveryByteAroundSpwnsBlock: %s', (_name, his) => {
        // Given - the block of Spwn's ssh configuration, led and taken back
        const [led, unled] = lead('ssh', 'include', '#');

        // When - it is led into his file, led again, then taken back
        const once = led(his, body);
        const lines = once.split(/(?<=\n)/u);
        const twice = led(once, body);
        const back = unled(once, body);

        // Then - three lines first, his bytes after them, the same file led again, and his bytes once taken back
        expect([
            lines[0]?.startsWith('#'),
            lines[1],
            lines[2]?.startsWith('#'),
            lines.slice(3).join(''),
            twice,
            back,
        ]).toStrictEqual([true, `${body}\n`, true, his, once, his]);
    });
});
