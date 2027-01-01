import { invoke } from '@tauri-apps/api/core';

import type { Opened } from '../../../application/gateway/shell.ts';
import { refusalOf } from './login.ts';

/**
 * Open in your editor, pressed: the process asks the engine where the file of this name is, and has macOS open it in
 * the text editor. The window hands a name and no path.
 */
export async function editFile(
    name: string,
    app: string,
    ask: (command: string, asked: Record<string, string>) => Promise<unknown> = invoke,
): Promise<Opened> {
    try {
        await ask('files_edit', { name });
        return { state: 'done' };
    } catch (error) {
        return { state: 'refused', why: refusalOf(error, app) };
    }
}
