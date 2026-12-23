import { parse, probe, shown } from '../check.ts';

const curl = ['/usr/bin/curl', '-fsS', '-o', '/dev/null', '--max-time', '5', '--'];

// value: checks that are one, each with the command that asks it.
const held = [
    ['https://web.example/health', [...curl, 'https://web.example/health']],
    ['http://127.0.0.1:8080/', [...curl, 'http://127.0.0.1:8080/']],
    ['http://[::1]:8080/up', [...curl, 'http://[::1]:8080/up']],
    ['web:5432', ['/usr/bin/nc', '-z', '-w', '5', 'web', '5432']],
    ['[fd00::1]:22', ['/usr/bin/nc', '-z', '-w', '5', 'fd00::1', '22']],
] as const;

// value: words that are no check, among them every one a program could read as one of its options.
const none = [
    '',
    'web',
    'web:',
    'web:0',
    'web:65536',
    'web:08',
    'web:http',
    ':80',
    '-e:80',
    '--exec=x:80',
    'ftp://web.example/',
    'https://',
    'https://user:secret@web.example/',
    'https://-o/',
    'http://web example/',
    'web\n:80',
    'fd00::1:22',
    'https://web.example/\u001B[2J',
    'http://127.0.0.1::8080',
    'http://::1',
    'http://a:65536:080',
    'http://[b]',
    'http://[0]',
    'http://[127.0.0.1]/',
    'http://[1:2:3:4:5:6:7:8:9]/',
    'http://[::1::]/',
];

describe('check', () => {
    test('testACheckIsAURLOrAHostAndAPort: a check is an http or https URL with a host, or a host and a port, and nothing a program reads as an option', () => {
        // Given - checks that are one, and words that are none

        // When - each is parsed
        const parsed = held.map(([check]) => {
            const [read, ok] = parse(check);
            return [check, ok, probe(read)];
        });
        const refused = none.filter((check) => parse(check)[1]);

        // Then - each check is held with its command, and no other word is
        expect([parsed, refused]).toStrictEqual([
            held.map(([check, run]) => [check, true, run]),
            [],
        ]);
    });

    test.each([
        ['https://web.example/health?token=hunter2', 'https://web.example/health'],
        ['https://web.example:8443/up#key=opensesame', 'https://web.example:8443/up'],
        ['http://[::1]:8080/up?a=1#b', 'http://[::1]:8080/up'],
        ['https://web.example#key?still', 'https://web.example'],
        ['https://web.example/health', 'https://web.example/health'],
        ['web:5432', 'web:5432'],
        ['', ''],
    ])(
        'testACheckIsShownToItsPathAlone: %s is said %s, never its query nor its fragment',
        (check, said) => {
            // Given - a check, some with a query or a fragment that holds a secret

            // When - it is written as an answer carries it
            const answered = shown(check);

            // Then - it stops before the first of the two
            expect(answered).toBe(said);
        },
    );
});
