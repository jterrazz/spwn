import { asking, askpassOf, questionOf } from '../asking.ts';

// value: the engine inside the app's bundle, as the desktop places it, every link followed.
const bundled = '/Applications/Spwn Next.app/Contents/Resources/bin/spwn-engine';

// value: a question of the rights of a plan, as sudo hands it to the program that asks the owner.
const question =
    'Spwn asks the rights of an administrator for this plan alone, to run install git (apt-get install git). Password: ';

describe('asking', () => {
    test("the program that asks the owner is named by the desktop app alone: the engine of the app's own bundle on a Mac, and none for an engine run from no app or on any other system", () => {
        // Given - where an engine may run from

        // Then - the bundle's engine names itself on a Mac; a build in a folder, the sources' runtime, an unread file and another system name none
        expect([
            askpassOf({ mac: true, resolved: bundled }),
            askpassOf({ mac: true, resolved: '/Users/admin/l2/bin/spwn-engine' }),
            askpassOf({ mac: true, resolved: process.execPath }),
            askpassOf({ mac: true, resolved: undefined }),
            askpassOf({ mac: false, resolved: bundled }),
        ]).toStrictEqual([bundled, '', '', '', '']);
    });

    test('started with the question as its one word, the program asks it, writes what the owner typed as one line and ends 0; refused, it writes nothing and ends 1; with any other words it asks nothing', async () => {
        // Given - an owner who types a password, one who refuses, and what each run wrote
        const [asked, wrote]: [string[], string[]] = [[], []];
        const typing = async (said: string): Promise<string | undefined> => {
            asked.push(said);
            return await Promise.resolve('correct horse ');
        };
        const typed = new Map([['an owner', 'correct horse ']]);
        const refusing = async (said: string): Promise<string | undefined> => {
            asked.push(said);
            return await Promise.resolve(typed.get('nobody'));
        };
        const out = (text: string): void => {
            wrote.push(text);
        };

        // When - the program is started as sudo starts it for each, then as the engine
        const ended = [
            await asking([question], { ask: typing, out }),
            await asking([question], { ask: refusing, out }),
            await asking(['internal', 'engine'], { ask: typing, out }),
        ];

        // Then - 0 with the line typed, 1 with nothing written, and no answer where it is no question; asked twice
        expect([ended, wrote, asked]).toStrictEqual([
            [0, 1, undefined],
            ['correct horse \n'],
            [question, question],
        ]);
    });

    test('this program asks the owner only when its words are the question of a plan alone, as sudo starts it', () => {
        // Given - the words the program may be started with

        // Then - the question alone is asked; the engine's own words, a question beside another word, and no word are not
        expect([
            questionOf([question]),
            questionOf(['internal', 'engine']),
            questionOf(['internal', 'root-plan']),
            questionOf([question, 'more']),
            questionOf(['--help']),
            questionOf([]),
        ]).toStrictEqual([question, undefined, undefined, undefined, undefined, undefined]);
    });
});
