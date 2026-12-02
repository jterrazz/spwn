import { data, state } from '../place.ts';

function reading(env: Readonly<Record<string, string>>): (name: string) => string | undefined {
    return (name) => env[name];
}

describe('place', () => {
    test('testTheStateIsPlacedByTheHomeAlone', () => {
        // Given - homes written clean, beside a root of state the system names, and homes that are not
        const cases = [
            [{ HOME: '/homes/ada' }, '/homes/ada/.local/state/spwn-next'],
            [
                { HOME: '/homes/ada', XDG_STATE_HOME: '/elsewhere' },
                '/homes/ada/.local/state/spwn-next',
            ],
            [{ HOME: 'ada' }, ''],
            [{ HOME: '/homes/ada/../bob' }, ''],
            [{ HOME: '/homes/ada/' }, ''],
            [{ HOME: '/homes/./ada' }, ''],
            [{ XDG_STATE_HOME: '/elsewhere' }, ''],
        ] as const;

        // Then - the home alone places the state, and a home not written clean places none
        expect(cases.map(([env]) => state(reading(env)))).toStrictEqual(
            cases.map(([, want]) => want),
        );
    });

    test('testTheDataIsPlacedByTheHomeAlone', () => {
        // Given - a home, one beside a root of data the system names, and homes that place nothing
        const cases = [
            [{ HOME: '/homes/ada' }, '/homes/ada/.local/share/spwn-next'],
            [
                { HOME: '/homes/ada', XDG_DATA_HOME: '/elsewhere' },
                '/homes/ada/.local/share/spwn-next',
            ],
            [{ HOME: 'ada' }, ''],
            [{ HOME: '/homes/ada/../bob' }, ''],
            [{ XDG_DATA_HOME: '/elsewhere' }, ''],
        ] as const;

        // Then - the data is placed as the state is: by the home alone
        expect(cases.map(([env]) => data(reading(env)))).toStrictEqual(
            cases.map(([, want]) => want),
        );
    });
});
