import { Crossed } from '../crossed.ts';

const mebi = 1024 * 1024;

describe('Crossed', () => {
    test('what a long copy leaves is collected as it goes, each sixteen megabytes, whichever way they went', () => {
        // Given - a connection that counts what crosses it
        let collected = 0;
        const crossed = new Crossed(() => {
            collected += 1;
        });

        // When - less than that crosses, then fifty megabytes in parts
        crossed.add(15 * mebi);
        const before = collected;
        for (let part = 0; part < 50; part += 1) {
            crossed.add(mebi);
        }

        // Then - nothing is collected for little, then once for each sixteen
        expect([before, collected]).toStrictEqual([0, 4]);
    });
});
