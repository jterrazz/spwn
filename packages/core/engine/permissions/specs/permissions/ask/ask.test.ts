import { mac, pane, run, told } from '../../../__tests__/permissions/mac.ts';
import { Runner, words } from '../../../__tests__/permissions/runner.adapter.ts';
import { over } from '../../../composition.ts';
import type { Told } from '../../../composition.ts';

// value: one way of asking a permission: the words typed, the door and what the window told, then the outcome the
// declaration lists for it: what is answered, the exit, the programs run, and what is refused.
type Asking = {
    readonly answered: string;
    readonly args: readonly string[];
    readonly door: Runner;
    readonly exit: number;
    readonly ran: readonly string[];
    readonly refused: string;
    readonly told: Told;
};

function opened(permission: string, place: string): string {
    return `{"permission":"${permission}","says":"In System Settings, check ${place} for Spwn Next."}\n`;
}

function refusedAsking(name: string, refused: string, window: Told = told()): Asking {
    return {
        answered: '',
        args: ['permissions', 'ask', name],
        door: mac(0),
        exit: 2,
        ran: [],
        refused,
        told: window,
    };
}

function openedAsking(name: string, answered: string, ran: string, window: Told): Asking {
    return {
        answered,
        args: ['permissions', 'ask', name],
        door: mac(0),
        exit: 0,
        ran: [ran],
        refused: '',
        told: window,
    };
}

// value: every way of asking: a pane opened, refusals by name and by state, settings that do not open.
function askings(): readonly Asking[] {
    return [
        openedAsking(
            'Local Network',
            opened('Local Network', 'Privacy & Security, Local Network'),
            `/usr/bin/open ${pane}`,
            told(),
        ),
        openedAsking(
            'Open at login',
            opened('Open at login', 'General, Login Items'),
            '/usr/bin/open x-apple.systempreferences:com.apple.LoginItems-Settings.extension',
            told(),
        ),
        openedAsking(
            'Notifications',
            opened('Notifications', 'Notifications'),
            '/usr/bin/open x-apple.systempreferences:com.apple.Notifications-Settings.extension',
            told({ Notifications: 'missing' }),
        ),
        {
            answered:
                '{"permission":"Notifications","says":"macOS has not asked yet, so its list does not hold Spwn Next: open Spwn Next, then Settings, and press Allow beside Notifications."}\n',
            args: ['permissions', 'ask', 'Notifications'],
            door: mac(0),
            exit: 0,
            ran: [],
            refused: '',
            told: told({ Notifications: 'not-asked' }),
        },
        openedAsking(
            'Touch ID',
            opened('Touch ID', 'Touch ID & Password'),
            '/usr/bin/open x-apple.systempreferences:com.apple.Touch-ID-Settings.extension',
            told(),
        ),
        refusedAsking('local-network', 'permissions.no-permission: local-network'),
        refusedAsking('local network', 'permissions.no-permission: local network'),
        refusedAsking('TOUCH ID', 'permissions.no-permission: TOUCH ID'),
        refusedAsking('Microphone', 'permissions.no-permission: Microphone'),
        refusedAsking('accessibility', 'permissions.no-permission: accessibility'),
        refusedAsking(
            'Notifications',
            'permissions.already-granted: Notifications',
            told({ Notifications: 'granted' }),
        ),
        {
            answered: '',
            args: ['permissions', 'ask', 'Local Network'],
            door: mac(1),
            exit: 1,
            ran: [`/usr/bin/open ${pane}`],
            refused:
                'permissions.not-opened: Privacy & Security, Local Network: LSOpenURLsWithRole() failed',
            told: told(),
        },
    ];
}

describe('ask', () => {
    test('testEveryDeclaredOutcomeOfAsking', async () => {
        // Given - every way of asking: a pane opened, refusals by name and by state, settings that do not open
        const cases = askings();

        // When - each is asked
        const read = [];
        for (const one of cases) {
            const [exit, answered, refused] = await run(over(one.door, one.told), ...one.args);
            read.push({ answered, exit, ran: words(one.door.asked), refused });
        }

        // Then - each answers its declared outcome, and runs the one fixed path of `open` or nothing
        expect(read).toStrictEqual(
            cases.map((one) => ({
                answered: one.answered,
                exit: one.exit,
                ran: one.ran,
                refused: one.refused,
            })),
        );
    });

    test('testADoorThatCannotRunOpenIsNotOpened', async () => {
        // Given - a door that runs no program
        const empty = new Runner({});

        // When - a permission is asked
        const [exit, , refused] = await run(
            over(empty, told()),
            'permissions',
            'ask',
            'Open at login',
        );

        const noDoor = await run(over(undefined, told()), 'permissions', 'ask', 'Open at login');

        // Then - it is a failure to open, never a permission asked
        expect(exit).toBe(1);
        expect(refused.startsWith('permissions.not-opened: General, Login Items: ')).toBe(true);
        expect(noDoor[2]).toBe(
            'permissions.not-opened: General, Login Items: the engine was handed no door to this Mac',
        );
    });
});
