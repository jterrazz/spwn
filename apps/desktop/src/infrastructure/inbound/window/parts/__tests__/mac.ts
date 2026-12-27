import type { Opened } from '../../../../../application/gateway/shell.ts';

const DONE: Opened = { state: 'done' };

// value: a Mac whose app opens a sign-in in Terminal, at once or, when `slow`, once it is told to answer; its window
// value: comes back in front when told.
export function mac(opened: 'slow' | Opened = DONE) {
    const calls: string[] = [];
    const heard = new Set<() => void>();
    const waiting: ((answer: Opened) => void)[] = [];
    const shell = {
        app: 'Spwn',
        system: 'macos',
        allow: () => undefined,
        drawn: () => undefined,
        focused: (back: () => void) => {
            heard.add(back);
            return () => {
                heard.delete(back);
            };
        },
        keep: () => undefined,
        kept: () => undefined,
        signIn: async (machine: string, service: string) => {
            calls.push(`${service} on ${machine}`);
            return opened === 'slow'
                ? await new Promise<Opened>((resolve) => {
                      waiting.push(resolve);
                  })
                : await Promise.resolve(opened);
        },
    } as const;
    return {
        answer: (told: Opened): void => {
            waiting.shift()?.(told);
        },
        back: (): void => {
            for (const one of heard) {
                one();
            }
        },
        calls,
        heard,
        shell,
    };
}
