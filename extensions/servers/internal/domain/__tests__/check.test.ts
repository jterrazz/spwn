import { parse, probe } from '../check.ts';

describe('check', () => {
    test('testACheckIsAURLOrAHostAndAPort: a check is an http or https URL with a host, or a host and a port, and nothing a program reads as an option', () => {
        // Given - checks that are one, each with the command that asks it, and words that are none
        const held = [
            [
                'https://web.example/health',
                ['curl', '-fsS', '-o', '/dev/null', '--max-time', '5', '--', 'https://web.example/health'],
            ],
            [
                'http://127.0.0.1:8080/',
                ['curl', '-fsS', '-o', '/dev/null', '--max-time', '5', '--', 'http://127.0.0.1:8080/'],
            ],
            [
                'http://[::1]:8080/up',
                ['curl', '-fsS', '-o', '/dev/null', '--max-time', '5', '--', 'http://[::1]:8080/up'],
            ],
            ['web:5432', ['nc', '-z', '-w', '5', 'web', '5432']],
            ['[fd00::1]:22', ['nc', '-z', '-w', '5', 'fd00::1', '22']],
        ] as const;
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
        ];

        // When - each is parsed
        const parsed = held.map(([check]) => {
            const [read, ok] = parse(check);
            return [check, ok, probe(read)];
        });
        const refused = none.filter((check) => parse(check)[1]);

        // Then - each check is held with its command, and no other word is
        expect(parsed).toStrictEqual(held.map(([check, run]) => [check, true, run]));
        expect(refused).toStrictEqual([]);
    });
});
