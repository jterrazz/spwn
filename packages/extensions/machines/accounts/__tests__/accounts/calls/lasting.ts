import type { Lasting } from '@spwn/core/engine/extensiontest';
import { Mode, refused } from '@spwn/core/extension';
// value: the refusal of a machine at rest, as its host says it.
export const resting = (was: 'stopped' | 'unmade'): Mode =>
    new Mode({
        code: 'machine.resting',
        repair: 'look',
        resting: was,
        type: refused,
        when: 'it ran nothing',
    });

// value: a program that names a page its entry does not allow.
export const elsewhere = 'start one /held\nLogin at:\nhttps://evil.example/login\n';

// value: a program that says what it is handed, then waits a quarter of an hour, until its machine ends it.
export function waiting(said: string): Lasting {
    return async (say, signal, pass) => {
        const ended = Promise.withResolvers<never>();
        signal.addEventListener('abort', () => {
            ended.reject(new Error('ended'));
        });
        say(said);
        pass(900_000);
        return await ended.promise;
    };
}
