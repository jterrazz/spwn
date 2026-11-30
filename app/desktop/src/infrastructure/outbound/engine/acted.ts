import type { Outcome } from '@spwn/extension';

import type { Call } from '../../../application/gateway/engine.ts';
import { parsed } from './watched.ts';
import type { Heard, Transport } from './watched.ts';

// value: the call and the permission of the Allow the owner presses for the notifications: macOS asks it of the app
// value: that posts them, so the process asks it, and never the engine.
const ALLOWED = { call: 'permissions.ask', target: 'Notifications' } as const;

// value: the words an act answers for the owner to finish it elsewhere, the link or the code a sign-in prints: the
// value: `code` of its answer, as the engine wrote it; nothing for an answer that carries none.
function codeOf(answer: unknown): string | undefined {
    if (typeof answer !== 'object' || answer === null || !('code' in answer)) {
        return undefined;
    }
    const { code } = answer;
    return typeof code === 'string' && code.trim() !== '' ? code.trim() : undefined;
}

// value: what one line told of an act became, said of the call `on` its thing: nothing yet for a document of a watch.
function outcomeOf(heard: Heard, on: string): Outcome | undefined {
    if (heard.kind === 'ended') {
        return {
            state: 'refused',
            why: `${on} was not made: the engine ended the call before it answered`,
        };
    }
    if (heard.kind !== 'line') {
        return { state: 'refused', why: `${on} was not made: ${heard.said}` };
    }
    const line = parsed(heard.line);
    switch (line?.kind) {
        case 'answer': {
            const code = codeOf(line.answer);
            return {
                says:
                    code === undefined
                        ? `The engine made ${on}`
                        : `The engine made ${on}, and said: ${code}`,
                state: 'done',
            };
        }
        case 'failure': {
            const { repair, when } = line.failure;
            return {
                state: 'refused',
                why:
                    repair === undefined
                        ? `The engine said: ${when}`
                        : `The engine said: ${when}. ${repair}`,
            };
        }
        case 'lost': {
            return { state: 'refused', why: `${on} was not made: ${line.said}` };
        }
        default: {
            return undefined;
        }
    }
}

/**
 * An act of a page, asked once on a connection of its own with what the owner answered and the thing it was made on:
 * the engine judges both. Its answer is the act done; its failure is said in the engine's words, and what it asks to
 * do; an engine absent, lost or that ended the call says the act was not made, and why. Allow for the notifications
 * is handed to `allow`, the process's ask of macOS, and never to the engine.
 */
export async function acting(
    transport: Transport,
    asked: Call,
    allow: () => void,
): Promise<Outcome> {
    if (asked.call === ALLOWED.call && asked.target === ALLOWED.target) {
        allow();
        return {
            says: 'macOS asks you now whether Spwn Next may post notifications',
            state: 'done',
        };
    }
    const on = asked.target === undefined ? asked.call : `${asked.call} on ${asked.target}`;
    return await new Promise<Outcome>((resolve) => {
        let settled = false;
        const held: (() => void)[] = [];
        const hang = transport(
            asked.call,
            asked.arguments,
            (heard) => {
                const outcome = outcomeOf(heard, on);
                if (outcome !== undefined && !settled) {
                    settled = true;
                    for (const up of held) {
                        up();
                    }
                    resolve(outcome);
                }
            },
            {
                confirmed: asked.confirmed,
                ...(asked.target === undefined ? {} : { target: asked.target }),
            },
        );
        held.push(hang);
        if (settled) {
            hang();
        }
    });
}
