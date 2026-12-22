import { link } from '../../../../../engine/system/contract/errors.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { managedText } from '../text.ts';
import { unread } from '../ways.ts';

const file = '.ssh/authorized_keys';
const command =
    'iconv -f UTF-8 -t UTF-8 < .ssh/authorized_keys > /dev/null 2>&1 || { rm -f .ssh/authorized_keys.spwn-copy && cp -p .ssh/authorized_keys .ssh/authorized_keys.spwn-copy && chmod u+w .ssh/authorized_keys.spwn-copy && iconv -f LATIN1 -t UTF-8 < .ssh/authorized_keys > .ssh/authorized_keys.spwn-copy && mv -f .ssh/authorized_keys.spwn-copy .ssh/authorized_keys; }';

// value: what a person is told of a file that holds those bytes, each character one byte.
function told(bytes: string): string {
    try {
        return managedText(Buffer.from(bytes, 'latin1'));
    } catch (error) {
        const refused = held(unread('key', file, error));
        return `${refused?.said() ?? ''}; ${refused?.repair ?? ''}`;
    }
}

describe('ways', () => {
    test('a file that may be Latin-1 is said by its lines, with the conversion and what it changes', () => {
        // Given - two lines whose accents are single bytes, after one of ASCII
        const said = told('key one\n# caf\u00E9\nkey "secret-\u00E9"\n');

        // Then - the lines are named by number alone, and the command says what to check
        expect(said).toContain(`${file} is not UTF-8 text, on lines 2, 3;`);
        expect(said).toContain('retype the accented letters of lines 2, 3 alone');
        expect(said).toContain(
            `run \`${command}\`, then ask again: it rewrites every accented letter of the file, so check its lines with options afterwards`,
        );
        expect(said).not.toContain('secret-');
    });

    test.each([
        ['an accent already UTF-8 on another line', 'd\u00C3\u00A9marrer\ncaf\u00E9\n'],
        ['an accent already UTF-8 on the same line', 'ok\nd\u00C3\u00A9 caf\u00E9\n'],
        ['a mark of byte order', '\u00EF\u00BB\u00BFok\ncaf\u00E9\n'],
        ['a sign of replacement', '\u00EF\u00BF\u00BD\ncaf\u00E9\n'],
        ['a byte Latin-1 gives no letter', 'ok\nit\u0092s\n'],
    ])('no conversion is offered to a file with %s', (_, bytes) => {
        // Given - a file a conversion would spoil
        const said = told(bytes);

        // Then - only the line at fault is to be retyped
        expect(said).toContain('retype the accented letters of line 2 alone');
        expect(said).not.toContain('iconv');
    });

    test('the repair of a linked folder cannot be parted by a hang-up, and says what to look at when an entry stays', () => {
        // Given - the folder of the keys reached by a link
        const way = held(unread('key', file, link.of('dev: .ssh')))?.repair ?? '';

        // Then - the link goes and the folder takes its name where no hang-up reaches, and a way on is said
        expect(way).toContain("( trap '' HUP INT TERM; rm .ssh && mv .ssh.spwn-copy .ssh )");
        expect(way).toContain('look at that entry, a link that leads nowhere');
    });

    test('a file in UTF-16 is said as such, converted once and only when it is UTF-16 to its end', () => {
        // Given - a file in UTF-16, and one that another program added a line of ASCII to
        const wide = Buffer.from('\u{FEFF}key one\n# caf\u{E9}\n', 'utf16le').toString('latin1');
        const [whole, part] = [told(wide), told(`${wide}key two\n`)];

        // Then - both are named, and the second is never converted
        expect(whole).toContain(`${file} is UTF-16 text;`);
        expect(whole).toContain(command.replace('LATIN1', 'UTF-16'));
        expect(part).toContain('check every line and save it as UTF-8 text');
        expect(part).not.toContain('iconv');
    });

    test('a file with many lines at fault names the first ten', () => {
        // Given - twelve lines at fault
        const said = told('\u00E9\n'.repeat(12));

        // Then - the others are counted
        expect(said).toContain('on lines 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 and 2 more;');
    });
});
