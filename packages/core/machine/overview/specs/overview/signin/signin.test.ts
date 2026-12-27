import { judge } from '../../../internal/application/check.ts';

const check = {
    name: 'lamp-auth',
    summary: 'Whether the lamp knows its owner.',
    read: ['lamp', 'whoami'],
    values: { broken: 'broken', 'signed-in': 'signed in', 'signed-out': 'signed out' },
    fix: 'Sign the lamp in.',
    'sign-in': 'lamp',
};

function signin(
    want: string,
    printed: string,
    given: Parameters<typeof judge>[0] = check,
): unknown {
    return judge(given, want, [{ exit: 0, output: printed }], new Date(0)).signin;
}

describe('signin', () => {
    test('a row serves the key of its service, when it is wanted signed in and read signed out alone', () => {
        // Given - a check that names its service, and the same one that names none
        const { 'sign-in': _none, ...plain } = check;

        // Then - signing in is offered where it mends the row, and nowhere else
        expect({
            broken: signin('signed-in', 'broken'),
            'signed in': signin('signed-in', 'signed in'),
            'signed out': signin('signed-in', 'signed out'),
            'signed out, naming no service': signin('signed-in', 'signed out', plain),
            unread: signin('signed-in', 'the lamp said something else'),
            'wanted signed out, read signed in': signin('signed-out', 'signed in'),
        }).toStrictEqual({
            broken: undefined,
            'signed in': undefined,
            'signed out': 'lamp',
            'signed out, naming no service': undefined,
            unread: undefined,
            'wanted signed out, read signed in': undefined,
        });
    });
});
