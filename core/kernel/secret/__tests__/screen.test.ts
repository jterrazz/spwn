import { issued, kept, screen } from '../screen.ts';
import { marker } from '../value.ts';

// value: an issuer literal built by join, so no file holds a string a push protection reads as a token.
function token(...parts: readonly string[]): string {
    return parts.join('');
}

// value: a dumped environment whose secrets hold the values given, in the order it names them.
function environment(...held: readonly string[]): string {
    const names = [
        ['PASS', 'WORD='],
        ['PGPASS', 'WORD='],
        ['MY_API', '_KEY='],
        ['export DB', '_PWD='],
    ];
    const lines = names.map((name, at) => token(...name, held[at] ?? ''));
    return ['HOME=/home/dev', ...lines, 'PWD=/srv'].join('\n');
}

const shapes: readonly (readonly [string, string, string])[] = [
    ['GitHub', `token ${token('g', 'hp_A1b2C3')} set`, 'token withheld set'],
    ['GitHub fine-grained', token('github', '_pat_', '11ABCDEF_xyz'), 'withheld'],
    ['Anthropic', `key=${token('sk-', 'ant-', 'api03-abc')}`, 'key=withheld'],
    ['an sk- key', token('sk', '-', `proj-${'x'.repeat(16)}`), 'withheld'],
    ['an npm registry token', token('n', 'pm_A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8'), 'withheld'],
    ['a Stripe key', token('sk', '_live_', 'A1b2C3d4E5f6G7h8I9j0'), 'withheld'],
    ['a Stripe restricted key', token('rk', '_test_', 'A1b2C3d4E5f6G7h8I9j0'), 'withheld'],
    ['Slack', token('xo', 'xb-', '1234-5678'), 'withheld'],
    ['a Slack app token', token('xa', 'pp-', '1-A0123-456-abcdef'), 'withheld'],
    [
        'a JWT',
        `${token('ey', 'JhbGciOiJIUzI1NiJ9')}.${token('ey', 'JzdWIiOiIxIn0')}.c2lnbmF0dXJl`,
        'withheld',
    ],
    ['an AWS key', `id ${token('AK', 'IA', 'ABCDEFGHIJKLMNOP')}.`, 'id withheld.'],
    [
        'a private key',
        token('-----BEGIN RSA ', 'PRIVATE KEY-----\nabc\n-----END RSA ', 'PRIVATE KEY-----\nafter'),
        'withheld\nafter',
    ],
    [
        "a URL's userinfo",
        'fetch refused for https://bot:hunter2@github.com/o/r',
        'fetch refused for https://withheld@github.com/o/r',
    ],
    ['a password holding a slash', 'https://bot:pa/ss@host/x', 'https://withheld@host/x'],
    [
        "a token as a URL's user",
        `clone https://${token('a1b2c3d4', 'e5f6a7b8c9d0e1f2')}@github.com/o/r`,
        'clone https://withheld@github.com/o/r',
    ],
    ['a token query', 'GET /hook?id=4&token=hunter2 200', 'GET /hook?id=4&token=withheld 200'],
    [
        "the query's other secret names",
        'GET /x?api_key=hunter2&client_secret=s3&sig=abc&X-Amz-Signature=f00&page=2 200',
        'GET /x?api_key=withheld&client_secret=withheld&sig=withheld&X-Amz-Signature=withheld&page=2 200',
    ],
    [
        'an Authorization header',
        'Authorization: Bearer hunter2 sent',
        'Authorization: Bearer withheld sent',
    ],
    [
        'an Authorization header in JSON',
        '{"Authorization": "Bearer hunter2"}',
        '{"Authorization": "Bearer withheld"}',
    ],
    [
        "a token in a URL's path",
        `post https://hooks.slack.com/services/T0AB12CD3/B0EF45GH6/${token('a1B2c3D4', 'e5F6g7H8i9J0k1L2')}`,
        'post https://hooks.slack.withheld',
    ],
    ['a UUID', 'machine 123e4567-e89b-12d3-a456-426614174000 gone', 'machine withheld gone'],
    ['a bare base64 run', 'pass QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo0MTIz now', 'pass withheld now'],
    ['a 32 hex run', '0123456789abcdef0123456789abcdef', 'withheld'],
    ['a 40 hex run in capitals', 'A1B2C3D4E5'.repeat(4), 'withheld'],
    [
        'a mixed base64url run of short segments',
        'set Ab3_dE5-fG7h_Ij9-kL1m_No3-pQ5r_St7-uV9w_Xy1 now',
        'set withheld now',
    ],
    [
        'a mixed base64 run that starts at a slash',
        'pass /Ab3dE5fG7hIj9kL1mNo3pQ5rSt7uV9wXy1 now',
        'pass withheld now',
    ],
    ['a GitLab token', token('gl', 'pat-', 'A1b2C3d4E5f6G7h8I9j0'), 'withheld'],
    ['a Google API key', token('AI', 'za', 'SyA1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6q'), 'withheld'],
    ['a password holding an at', 'https://bob:p@ssw0rd@host/x', 'https://withheld@host/x'],
    [
        "a password before a scope's path",
        'https://bot:hunter2@registry.example/@scope/pkg',
        'https://withheld@registry.example/@scope/pkg',
    ],
    [
        "a token as long as a test's name",
        '--- FAIL: Ab3dE5fG7hIj9kL1mNo3pQ5rSt7uV9wXy1zA2bC (0.01s)',
        '--- FAIL: withheld (0.01s)',
    ],
    [
        'a password in a JSON value',
        '{"url":"https://bob:hunter2@host"}',
        '{"url":"https://withheld@host"}',
    ],
    [
        'a query named for a secret after any word',
        'GET /u?app_secret=hunter2hunter2&bot_token=1234 200',
        'GET /u?app_secret=withheld&bot_token=withheld 200',
    ],
    [
        'a passphrase of capitalised words',
        'pass CorrectHorseBatteryStapleZebraLimeTango2024 now',
        'pass withheld now',
    ],
    [
        'a password of digits and a semicolon',
        'https://admin:2024;Winter@db.internal/x',
        'https://withheld@db.internal/x',
    ],
    [
        "a password after a domain's user",
        'open smb://CORP;bob:hunter2@nas/share',
        'open smb://withheld@nas/share',
    ],
    [
        'a password given to a command',
        `login ${token('--pass', 'word=', 'hunter2')} failed`,
        `login ${token('--pass', 'word=', 'withheld')} failed`,
    ],
    [
        'a quoted secret',
        `run ${token('SEC', 'RET=', "'correct horse'")} now`,
        `run ${token('SEC', 'RET=', 'withheld')} now`,
    ],
    [
        "a dumped environment's words",
        environment('correct horse', 'a"b c', 'abc', 'x y'),
        environment('withheld', 'withheld', 'withheld', 'withheld'),
    ],
    [
        'a Cookie header',
        `> ${token('Cook', 'ie: ', 'sid=', 'hunter2; theme=dark')}\nend`,
        `> ${token('Cook', 'ie: ', 'withheld')}\nend`,
    ],
    [
        'a Set-Cookie header',
        `'${token('set-cook', 'ie: ', 'sid=', 'hunter2; Path=/')}' sent`,
        `'${token('set-cook', 'ie: ', 'withheld')}' sent`,
    ],
    [
        'a key in a header',
        `${token('X-Api', '-Key: ', 'hunter2')} refused`,
        `${token('X-Api', '-Key: ', 'withheld')} refused`,
    ],
    [
        'a token in a header',
        token('"PRIVATE', '-TOKEN": "', 'hunter2"'),
        token('"PRIVATE', '-TOKEN": "', 'withheld"'),
    ],
];

// value: a secret said beside its name, each as a tool prints it, and what is left of it.
const said: readonly (readonly [string, (value: string) => string])[] = [
    ['an option', (value) => token('login --pass', 'word ', value, ' --host db')],
    ['an option of a token', (value) => token('gh --with-to', 'ken ', value)],
    ['a line of settings', (value) => token('user: bob\npass', 'word: ', value, '\nport: 1')],
    ['a value in a sentence', (value) => token('used to', 'ken: ', value, ' for dev')],
    ['a value with spaces around', (value) => token('api_', 'key = ', value)],
    ['JSON', (value) => token('{"pass', 'word": "', value, '", "port": 1}')],
    ['curl', (value) => token('curl -fsS -', 'u bot:', value, ' https://x.dev')],
    ['curl in full', (value) => token('curl --us', 'er bot:', value, ' https://x.dev')],
    ['sshpass', (value) => token('sshpass -', 'p ', value, ' ssh dev')],
    ['PASS', (value) => token('PA', 'SS=', value, ' run')],
    ['KEY', (value) => token('K', 'EY=', value, ' run')],
    ['a short name', (value) => token('DB_PA', 'SS=', value, ' run')],
];

const sentences: readonly string[] = [
    '--password is required',
    'pass --token or set GITHUB_TOKEN',
    'use --password-file /run/secret',
    'give it with --password <value>',
    'invalid token: expired',
    'the token: it has expired, sign in again',
    'secret: not found',
    'password: required',
    'SyntaxError: Unexpected token: "return"',
    'credential: /run/token cannot be read',
    'docker run -u 1000:1000 alpine',
    'COMPASS=north BYPASS=1 MONKEY=banana',
    'export PASS=$SECRET KEY=/run/key',
    '{"password": null, "token": ""}',
    `a variable is handed under its own name, \`TOKEN: \${TOKEN}\`, never as a value`,
    'the rule has to allow every command (NOPASSWD: ALL). One for apt-get alone does not',
];

const hex40 = '0a1b2c3d4e'.repeat(4);
const hex64 = '0a1b2c3d'.repeat(8);

const ownData: readonly string[] = [
    '/srv/build/0123456789abcdef0123456789abcdef/x',
    `~build/${'ab12'.repeat(9)}`,
    `spwn v3.1.0-144-g833ff9985 (${hex40})`,
    `ghcr.io/cirruslabs/macos@sha256:${'A1b2'.repeat(16)}`,
    `commit ${hex40}`,
    `digest ${hex64}`,
    'SHA256:76MCcfWNZv0Ixcc4fM0b6Ue1o8l7W1Xo0n3zKhK1Vy4',
    'you@example.com, read:org, git@github.com:o/r.git',
    'machine spwn-gate-cold-2026-11-13-redaction not found',
    'refs/heads/feat/redaction-pre-verify1-2026-11-13',
    'ssh://git@github.com/o/r.git',
    'http://localhost:4873/@jterrazz/x-2026-11-13-release-candidate',
    '/private/tmp/run/1f4e8ae8-830c-45f6-8826-69e96d7c385b/scratchpad',
    'GET /x?keyboard=qwerty&monkey=banana&turkey=1',
    'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl you@example.com',
    '"integrity": "sha512-z4PhNX7vuL3xVChQ1m2AB9Yg5AULVxXcg/SpIdNs6c5H0NE8XYXysP+DGNKHfuwvY7kxvUdBeoGlODJ6+SfaPg=="',
    `open https://github.com/Homebrew/homebrew-core/commit/${hex40}`,
    'curl -fsSL https://github.com/NixOS/nix/releases/download/2.24.9/nix-2.24.9.tar.xz',
    '--- FAIL: TestTripwireCatchesAnAnswerWith2Secrets (0.01s)',
    '{"url":"https://example.com:8080","email":"a@b.com"}',
    'https://x.io:8080,2024-01-01T10:00:00,me@x.io',
    'http://[fe80::1]:80/a@b',
    'PASSWORD= is empty: set PASSWORD, then run it again',
    'the password: ask your administrator',
    'accept the cookie: it keeps you signed in',
    'PWD=/srv OLDPWD=/home/dev TOKEN_FILE=/run/token max_tokens=4096',
];

// value: the oracle's JWT shape as Go writes it, which a backtracking engine reads in quadratic time; the screen reads
// the same shape by a scan of its own, held equal to this pattern on drawn texts.
const oracleJwt = /\beyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/gu;

// value: the Lehmer generator of Park and Miller, seeded, so a drawn text is the same on every run and every host.
function drawer(seed: number): (below: number) => number {
    let state = seed;
    return (below) => {
        state = (state * 48_271) % 2_147_483_647;
        return state % below;
    };
}

const letters = 'eeyyJJ..--__aZ0 ';

function drawn(draw: (below: number) => number): string {
    return Array.from({ length: 1 + draw(30) }, () => letters.charAt(draw(letters.length))).join(
        '',
    );
}

// value: the hostile texts: each starts a shape again and again and never ends it, 200 kB long; or holds many runs
// and segments in one word of a path, 400 kB long, where each was read against its whole word.
const hostile: readonly (readonly [string, string])[] = [
    ['segments of one path', `/a/${'aaaaaaaaaaaaaaaaaaa1-'.repeat(19_000)}`],
    ['runs of one word', `x${'.Ab3dE5fG7hIj9kL1mNo3pQ5rSt7uV9wXy1'.repeat(11_500)}`],
    ['UUIDs in a path', `/srv/${'123e4567-e89b-12d3-a456-426614174000/'.repeat(10_800)}`],
    ['JWT starts with no dot', 'eyJ-'.repeat(50_000)],
    ['JWT starts with one dot', `${'eyJ-'.repeat(50_000)}.a`],
    ['private key headers', '-----BEGIN A A A '.repeat(12_000)],
    ['authorization and blanks', `${'authorization:'.repeat(4000)}${' '.repeat(140_000)}`],
    ['a query run', `?${'tokenx'.repeat(32_000)}`],
    ['queries', '&a.b-c'.repeat(32_000)],
    ['names of secrets with no value', 'password-token.api_key'.repeat(9000)],
    ['headers with no value', 'x-api-key-'.repeat(20_000)],
    ['secrets said with no value', 'password: '.repeat(20_000)],
    ['options with no value', '--password '.repeat(18_000)],
    ['users with no secret', `curl ${'-u bot '.repeat(28_000)}`],
    ['quotes that never end', 'token: "'.repeat(25_000)],
    ['cookies with no value', 'cookie: '.repeat(25_000)],
    ['URLs with no user', 'https://'.repeat(24_000)],
    ['a run of runs', 'Ab3dE5fG7hIj9kL1mNo3pQ5rSt7uV9wXy1 '.repeat(5600)],
];

describe('screen', () => {
    test('testEachShapeIsWithheldAndTheWordsAroundIt', () => {
        // Given - one text of each shape the screen knows

        // Then - each is withheld, and the words around it are kept
        expect(shapes.map(([shape, text]) => [shape, ...screen(text)])).toStrictEqual(
            shapes.map(([shape, , want]) => [shape, want, true]),
        );
    });

    test.each(said)(
        'a secret given by %s is withheld, and the words around it kept',
        (_how, told) => {
            // Given - a value of letters and digits, and one of letters alone
            const values = [token('hunt', 'er2'), token('correct', 'horse')];

            // Then - the marker takes the place of each that is sure to be a value
            expect(screen(told(values[0] ?? ''))).toStrictEqual([
                told(marker).replace(`"${marker}"`, marker),
                true,
            ]);
            expect(kept(told(values[1] ?? '')).includes(values[1] ?? '')).toBe(
                _how === 'a value in a sentence',
            );
        },
    );

    test.each(sentences)('a sentence that only names a secret is kept: %s', (text) => {
        // Given - the words a person needs to read

        // Then - none is cut
        expect(kept(text)).toBe(text);
    });

    test('testTheMachinesOwnDataIsShown', () => {
        // Given - the data a machine writes: digests, hashes, refs, URLs, keys' public halves, names

        // Then - each is shown as it is
        expect(ownData.map((text) => screen(text))).toStrictEqual(
            ownData.map((text) => [text, false]),
        );
    });

    test('testAScreenKeepsItsLines', () => {
        // Given - three lines, the second holding a token
        const text = `line one\n\tkey ${token('g', 'ho_abc')}\nline three`;

        // Then - the lines are where they were
        expect(screen(text)[0]).toBe('line one\n\tkey withheld\nline three');
    });

    test('testIssuedIsTheShapesThatNameTheirIssuer', () => {
        // Given - shapes that name their issuer, and shapes that do not
        const naming = [
            token('g', 'hs_abc'),
            token('xo', 'xp-', '1-2'),
            token('x -----BEGIN OPENSSH ', 'PRIVATE KEY----- y'),
            token('AI', 'za', 'SyA1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6q'),
        ];
        const silent = [
            'QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo0MTIz',
            'https://bot:hunter2@host/',
            'disk-usage',
            '123e4567-e89b-12d3-a456-426614174000',
        ];

        // Then - Issued says yes to the first and no to the second
        expect([
            naming.map((text) => issued(text)),
            silent.map((text) => issued(text)),
        ]).toStrictEqual([
            [true, true, true, true],
            [false, false, false, false],
        ]);
    });

    test('testKeptIsScreensWordsWithoutTheFlag', () => {
        // Given - a text that holds a token
        const text = `key ${token('g', 'ho_abc')} after`;

        // Then - Kept is the screened words
        expect(kept(text)).toBe(screen(text)[0]);
        expect(kept(text)).not.toBe(text);
    });

    test('testAWordOfManyURLsIsShownWholeAndReadOnce', () => {
        // Given - a compact JSON of 20000 links
        const text = `{"links":[${'{"url":"https://x.dev/a","by":"a@b.com"},'.repeat(20_000)}{}]}`;

        // Then - its screen changes nothing
        expect(kept(text)).toBe(text);
    });

    // invariant: the bound is the test's own timeout, which a linear screen keeps by far on 400 kB, and which the
    // oracle's JWT pattern overruns on a backtracking engine, as a screen that reads a word once per run does.
    test.each(hostile)(
        'a hostile text is screened in linear time on a backtracking engine: %s',
        (_what, text) => {
            // Given - a text that starts a shape again and again, or holds many runs in one word, 200 to 400 kB long

            // Then - it is screened
            expect(kept(text).length).toBeGreaterThan(0);
        },
        300,
    );

    test("the JWT shape is read as the oracle's pattern reads it", () => {
        // Given - 4000 texts drawn from the letters of the shape, too short to be any other shape
        const draw = drawer(2026);
        const texts = Array.from({ length: 4000 }, () => drawn(draw));

        // Then - the screen withholds exactly what the oracle's pattern matches
        const differ = texts.filter((text) => kept(text) !== text.replaceAll(oracleJwt, marker));
        expect(differ).toStrictEqual([]);
    });
});
