import type { Thread } from '../../../primitives/board/display/contract.ts';
import { thread } from '../../../primitives/board/display/thread.ts';

/** The screen of the board in the program: the same display the page of the web hosts, in the frame of the app. */
export function board(document: Thread): string {
    return `<main class="screen">${thread(document)}</main>`;
}
