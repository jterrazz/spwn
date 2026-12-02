import { declare, read, resolve } from '../configuration.ts';

const declared = declare('depot', 'How depot runs.', {
    images: {
        default: '.spwn/images',
        help: 'where images are kept',
        json: 'images',
        kind: 'text',
    },
    full: { default: '10', help: 'the free tenth', json: 'nearly-full', kind: 'number' },
    loud: { default: 'false', help: 'whether it says more', json: 'loud', kind: 'yes-or-no' },
    token: { help: 'what signs it in', json: 'token', kind: 'text', secret: true },
});

function variables(set: Readonly<Record<string, string>>): (name: string) => string | undefined {
    return (name) => (Object.hasOwn(set, name) ? set[name] : undefined);
}

function file(
    sections: Readonly<Record<string, Readonly<Record<string, string>>>>,
): ReadonlyMap<string, ReadonlyMap<string, string>> {
    return new Map(
        Object.entries(sections).map(([name, keys]) => [name, new Map(Object.entries(keys))]),
    );
}

function refusal(act: () => unknown): string {
    try {
        act();
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
    return 'nothing refused';
}

// value: what a number given by the environment is read as, or the sentence it is refused in.
function number(value: string): number | string {
    try {
        const values = resolve([declared], {
            variable: variables({ SPWN_DEPOT_NEARLY_FULL: value }),
        });
        return read(declared, values.get('depot') ?? new Map<string, string>()).full;
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('configuration', () => {
    test('aNumberPastWhatJavaScriptHoldsWholeIsRefusedNamingTheKey', () => {
        // Given - numbers the oracle accepts and holds whole on 64 bits, past 2^53 on either side, and the last ones held
        const values = [
            '9007199254740992',
            '-9223372036854775808',
            '9007199254740991',
            '-9007199254740991',
        ];

        // Then - each past is refused naming the key, never rounded, and the last ones held are read whole
        expect(values.map((value) => number(value))).toStrictEqual([
            `configuration.refused: depot.nearly-full, from the variable SPWN_DEPOT_NEARLY_FULL: "9007199254740992" is past the numbers the program holds whole, from -9007199254740991 to 9007199254740991`,
            `configuration.refused: depot.nearly-full, from the variable SPWN_DEPOT_NEARLY_FULL: "-9223372036854775808" is past the numbers the program holds whole, from -9007199254740991 to 9007199254740991`,
            9_007_199_254_740_991,
            -9_007_199_254_740_991,
        ]);
    });

    test('anEmptyNumberOrYesOrNoIsRefusedNeverReadOverItsDefault', () => {
        // Given - a number and a yes or no set empty by the environment and by the file, and a text set empty
        const sources = [
            { variable: variables({ SPWN_DEPOT_NEARLY_FULL: '' }) },
            { variable: variables({ SPWN_DEPOT_LOUD: '' }) },
            { file: file({ depot: { 'nearly-full': '' } }) },
            { variable: variables({ SPWN_DEPOT_IMAGES: '' }) },
        ];

        // Then - the number and the yes or no are refused, and the text is read empty, as the oracle reads it
        expect(sources.map((source) => refusal(() => resolve([declared], source)))).toStrictEqual([
            'configuration.refused: depot.nearly-full, from the variable SPWN_DEPOT_NEARLY_FULL: "" is not a number',
            'configuration.refused: depot.loud, from the variable SPWN_DEPOT_LOUD: "" is not a yes-or-no',
            'configuration.refused: depot.nearly-full, from the file: "" is not a number',
            'nothing refused',
        ]);
    });

    test('aSecretNotSetIsNotShownAtAll', () => {
        // Given - a section resolved with no value for its secret
        const values = resolve([declared], {}).get('depot') ?? new Map<string, string>();

        // Then - the secret is not shown, neither set nor empty, and every other key is
        expect([...declared.shown(values).keys()]).toStrictEqual(['images', 'nearly-full', 'loud']);
    });

    test('testAValueIsItsDefaultThenTheFileThenTheEnvironment', () => {
        // Given - a section whose keys are set by its defaults, by the file and by the environment
        declared.sound();
        const resolved = resolve([declared], {
            file: file({ depot: { images: '/file', 'nearly-full': '20' } }),
            variable: variables({ SPWN_DEPOT_NEARLY_FULL: '30', SPWN_DEPOT_TOKEN: 's3cret' }),
        });
        const values = resolved.get('depot') ?? new Map<string, string>();

        // Then - each key is the last that set it, read in its shape, and a secret is shown set, never what it is
        expect(read(declared, values)).toStrictEqual({
            full: 30,
            images: '/file',
            loud: false,
            token: 's3cret',
        });
        const shown = declared.shown(values);
        expect([shown.get('token'), shown.get('images')]).toStrictEqual(['(set)', '/file']);
    });

    test('testAConfigurationThatIsWrongIsRefusedInASentenceThatNamesTheKey', () => {
        // Given - a number that is none, a key of the file nothing declares, a section of the file nothing declares
        const refused = [
            { variable: variables({ SPWN_DEPOT_NEARLY_FULL: 'lots' }) },
            { file: file({ depot: { colour: 'red' } }) },
            { file: file({ moon: {} }) },
        ];

        // Then - each is refused in a sentence that names the key and where its value came from
        expect(refused.map((source) => refusal(() => resolve([declared], source)))).toStrictEqual([
            'configuration.refused: depot.nearly-full, from the variable SPWN_DEPOT_NEARLY_FULL: "lots" is not a number',
            'configuration.refused: the file sets `depot.colour`, a key its section does not declare',
            'configuration.refused: the file has a section `moon`, which no unit of this build declares',
        ]);
    });

    test('testADeclarationIsWholeOrRefused', () => {
        // Given - a secret with a default, and a key with no sentence
        const leaking = declare('x', 'X.', {
            token: {
                default: 'hunter2',
                help: 'what signs it in',
                json: 'token',
                kind: 'text',
                secret: true,
            },
        });
        const silent = declare('x', 'X.', { images: { json: 'images', kind: 'text' } });

        // Then - each declaration is refused
        expect(
            refusal(() => {
                leaking.sound();
            }),
        ).toBe('x.token is a secret, and a secret has no default');
        expect(
            refusal(() => {
                silent.sound();
            }),
        ).not.toBe('nothing refused');
    });

    test('aNameAnObjectAlreadyHoldsIsNoKeyAndAValueIsQuotedAsGoQuotesIt', () => {
        // Given - a file that names what every object of JavaScript holds, and values Go's %q escapes
        const named = [
            { file: file({ constructor: {} }) },
            { file: file({ depot: { toString: 'x' } }) },
            { variable: variables({ constructor: '1' }) },
        ];
        const escaped = [
            'a\nb',
            'tab\there',
            'q"\\',
            '\u0007\u007F',
            '1e3',
            ' 7',
            '9223372036854775808',
            '-9223372036854775809',
        ];

        // Then - each name is refused or ignored as any other, and each value is refused quoted as the oracle quotes it
        expect(named.map((source) => refusal(() => resolve([declared], source)))).toStrictEqual([
            'configuration.refused: the file has a section `constructor`, which no unit of this build declares',
            'configuration.refused: the file sets `depot.toString`, a key its section does not declare',
            'nothing refused',
        ]);
        expect(
            escaped.map((value) =>
                refusal(() =>
                    resolve([declared], { variable: variables({ SPWN_DEPOT_NEARLY_FULL: value }) }),
                ).replace(
                    'configuration.refused: depot.nearly-full, from the variable SPWN_DEPOT_NEARLY_FULL: ',
                    '',
                ),
            ),
        ).toStrictEqual([
            String.raw`"a\nb" is not a number`,
            String.raw`"tab\there" is not a number`,
            String.raw`"q\"\\" is not a number`,
            String.raw`"\a\x7f" is not a number`,
            '"1e3" is not a number',
            '" 7" is not a number',
            '"9223372036854775808" is not a number',
            '"-9223372036854775809" is not a number',
        ]);
        expect(
            read(
                declared,
                new Map([
                    ['nearly-full', '-0042'],
                    ['loud', 'T'],
                ]),
            ),
        ).toStrictEqual({ full: -42, images: '', loud: true, token: '' });
    });
});
