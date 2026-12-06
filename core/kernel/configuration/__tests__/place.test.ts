import { data, here, placeOf, preferences, state } from '../place.ts';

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

    test('each channel places its own names: its command, its folders, its keychain service and its hosts', () => {
        // Given - one home, placed for each channel
        const home = reading({ HOME: '/homes/ada' });
        const both = (['release', 'next'] as const).map((channel) => placeOf(channel));

        // Then - the release under `spwn` and `sh.spwn.app`, its hosts bare; next under `spwn-next`, its hosts `.next`
        expect(
            both.map((at) => [
                at.app,
                at.program,
                at.leaf,
                at.keychain,
                at.id,
                at.hosts,
                state(home, at),
                data(home, at),
                preferences(at),
            ]),
        ).toStrictEqual([
            [
                'Spwn',
                'spwn',
                'spwn',
                'sh.spwn.app',
                'sh.spwn.app',
                '',
                '/homes/ada/.local/state/spwn',
                '/homes/ada/.local/share/spwn',
                '.config/spwn/preferences.yaml',
            ],
            [
                'Spwn Next',
                'spwn-next',
                'spwn-next',
                'sh.spwn.next',
                'sh.spwn.next',
                '.next',
                '/homes/ada/.local/state/spwn-next',
                '/homes/ada/.local/share/spwn-next',
                '.config/spwn-next/preferences.yaml',
            ],
        ]);
    });

    test('a run from the sources is placed as next', () => {
        // Given - the names this run is placed by

        // Then - they are next's
        expect(here).toStrictEqual(placeOf('next'));
    });
});
