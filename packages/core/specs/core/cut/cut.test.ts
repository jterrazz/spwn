import { storage } from '@spwn/extensions/storage';
import { settled } from '@spwn/test/double';

import { kept } from '../__setup__/kept.ts';
import { released } from '../__setup__/machines.ts';
import { devAndLab } from '../__setup__/steps.ts';

const unread = 'the disk of dev could not be read';
const full = 'nearly full';
const nearly = `Filesystem 1024-blocks Used Available Capacity Mounted on
/dev/vda1 100000 98000 2000 98% /
`;

// value: a running dev whose disk is nearly full, whose guest holds each read of it while `slow`; what the needs say of
// that disk, and how many times it was asked.
async function laid() {
    const held = { asked: 0, slow: true };
    const { on, tick } = await kept(100, {
        extensions: [storage()],
        guests: {
            answers: (_name, [program]) => ({
                errors: '',
                exit: 0,
                output: program === 'df' ? nearly : '',
            }),
            holds: (_name, [program]) => {
                held.asked += program === 'df' ? 1 : 0;
                return program === 'df' && held.slow;
            },
        },
        laid: devAndLab,
    });
    const says = async (): Promise<readonly boolean[]> => {
        const [, out] = await on.run('needs', 'list');
        return [out.includes(unread), out.includes(full)];
    };
    return { held, says, tick };
}

afterEach(settled);

describe('cut', () => {
    afterEach(released);

    test('a disk nearly full on a slow machine is said unread meanwhile, and nearly full from the next beat', async () => {
        // Given - the needs read once while dev was too slow to answer, which it no longer is
        const { held, says, tick } = await laid();
        const meanwhile = await says();
        held.slow = false;

        // When - a beat passes
        await tick();

        // Then - the need said that the disk could not be read, then that it is nearly full, at the cost of one asking
        expect([meanwhile, await says()]).toStrictEqual([
            [true, false],
            [false, true],
        ]);
        expect(held.asked).toBe(2);
    });

    test('a machine that stays too slow is asked by one beat, and by none after it', async () => {
        // Given - the needs read once while dev answers nothing of its disk
        const { held, says, tick } = await laid();
        await says();

        // When - three beats pass
        const asked: number[] = [];
        for (let beat = 0; beat < 3; beat += 1) {
            await tick();
            asked.push(held.asked);
        }

        // Then - the first alone asked again, and the disk is still said unread
        expect(asked).toStrictEqual([2, 2, 2]);
        await expect(says()).resolves.toStrictEqual([true, false]);
    });
});
