import type { Line, Log } from '@spwn/core/engine/engine';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';

// value: a log with no line, and the one way to write it a line as the engine writes one: the part of the program it
// is about, and what it says.
export type Opened = {
    readonly log: Log;
    readonly write: (from: string, says: string) => Promise<void>;
};

// value: the lines handed, each as the part that wrote it then what it says, and a line with no time named as one.
function said(lines: readonly Line[]): readonly string[] {
    return lines.flatMap((line) => [
        ...(line.at === '' ? ['a line with no time'] : []),
        `${line.from} ${line.says}`,
    ]);
}

async function readOnce(log: Log): Promise<readonly (readonly string[])[]> {
    const handed: (readonly string[])[] = [];
    await log.read(background(), false, (lines) => {
        handed.push(said(lines));
    });
    return handed;
}

// value: whether the lines handed reach `want` within five seconds.
async function seen(handed: readonly (readonly string[])[], want: number): Promise<boolean> {
    for (let tries = 0; tries < 500; tries += 1) {
        if (handed.flat().length >= want) {
            return true;
        }
        await Bun.sleep(10);
    }
    return false;
}

// invariant: every adapter of Log passes this suite, under the title of the Go test that runs it.
export function logCases(title: string, open: () => Promise<Opened>): void {
    test(`${title}: a log with no line hands none, once`, async () => {
        // Given - a log with no line
        const { log } = await open();

        // When - it is read
        const handed = await readOnce(log);

        // Then - one hand, empty
        expect(handed).toStrictEqual([[]]);
    });

    test(`${title}: the lines written are handed at once, oldest first`, async () => {
        // Given - a log the engine wrote two lines in
        const { log, write } = await open();
        await write('engine', 'opened');
        await write('example', 'noted');

        // When - it is read
        const handed = await readOnce(log);

        // Then - both at once, in order
        expect(handed).toStrictEqual([['engine opened', 'example noted']]);
    });

    test(`${title}: a follow hands each line written after, in order, and answers once its context is done`, async () => {
        // Given - a log with one line, followed
        const { log, write } = await open();
        await write('engine', 'opened');
        const [context, stop] = withCancel(background());
        const handed: (readonly string[])[] = [];
        const ended = log.read(context, true, (lines) => {
            handed.push(said(lines));
        });
        const first = await seen(handed, 1);

        // When - two lines are written after the follow began, then its context ends
        await write('engine', 'quit refused');
        await write('example', 'noted');
        const after = await seen(handed, 3);
        stop();
        const outcome = await Promise.race([
            ended.then(() => 'ended'),
            Bun.sleep(5000).then(() => 'outlived'),
        ]);

        // Then - the opening first, then each line written after in order, and the follow ended
        expect([first, after, outcome, handed[0], handed.flat()]).toStrictEqual([
            true,
            true,
            'ended',
            ['engine opened'],
            ['engine opened', 'engine quit refused', 'example noted'],
        ]);
    });
}
