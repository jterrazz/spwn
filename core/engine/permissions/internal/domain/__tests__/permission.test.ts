import { granted, missing, notAsked, notRead, program, said } from '../permission.ts';

describe('permission', () => {
    test('testTheProgramAsksThePagesFour', () => {
        // Given - what the program asks of its Mac

        // When - its names and which are required are read
        const names = program.map((one) => one.name);
        const required = program.filter((one) => one.required).map((one) => one.name);

        // Then - the four of the Permissions page, Local Network alone required
        expect(names).toStrictEqual([
            'Local Network',
            'Open at login',
            'Notifications',
            'Touch ID',
        ]);
        expect(required).toStrictEqual(['Local Network']);
    });

    test('testAnUnknownStateIsNotReadAndNeverGranted', () => {
        // Given - the four words, and words that are none of them
        const cases: readonly (readonly [string, string])[] = [
            [granted, granted],
            [missing, missing],
            [notAsked, notAsked],
            [notRead, notRead],
            ['', notRead],
            ['approved', notRead],
            ['true', notRead],
            ['Granted', notRead],
            ['Not asked', notRead],
        ];

        // When - each is read
        const read: readonly string[] = cases.map(([state]) => said(state));

        // Then - a word of the four is itself, and every other word is not read: none becomes granted
        expect(read).toStrictEqual(cases.map((one) => one[1]));
    });
});
