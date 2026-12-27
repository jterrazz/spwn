import { invoke } from '@tauri-apps/api/core';

import type { Opened, Ran, Shell } from '../../../application/gateway/shell.ts';

function refusedOf(error: unknown, app: string): string {
    return typeof error === 'string' && error !== ''
        ? error
        : `${app} did not answer: it may be closing`;
}

/**
 * One command as `reach_exec` answers it, `{ exit, output, said, cut, ended }`: an exit that is no whole number is
 * none, and an answer of any other shape is refused, saying it could not be read.
 */
export function ranOf(said: unknown): Ran {
    const ran: object = typeof said === 'object' && said !== null ? said : {};
    const exit: unknown = Reflect.get(ran, 'exit');
    const output: unknown = Reflect.get(ran, 'output');
    const told: unknown = Reflect.get(ran, 'said');
    const cut: unknown = Reflect.get(ran, 'cut');
    const ended: unknown = Reflect.get(ran, 'ended');
    if (
        typeof output !== 'string' ||
        typeof told !== 'string' ||
        typeof cut !== 'boolean' ||
        typeof ended !== 'boolean'
    ) {
        return { state: 'refused', why: 'what the command became could not be read' };
    }
    return {
        cut,
        ended,
        ...(typeof exit === 'number' && Number.isInteger(exit) ? { exit } : {}),
        output,
        said: told,
        state: 'ran',
    };
}

// invariant: a terminal is opened by the process alone, on the machine by its name; what refuses it is said in the
// invariant: process's words, and outside that process nothing answers, which is said of the app named `app`.
async function terminal(machine: string, app: string): Promise<Opened> {
    try {
        await invoke('reach_terminal', { machine });
        return { state: 'done' };
    } catch (error) {
        return { state: 'refused', why: refusedOf(error, app) };
    }
}

// invariant: one command is run by the process alone, as its words, never as a line a shell reads.
async function exec(machine: string, command: readonly string[], app: string): Promise<Ran> {
    try {
        return ranOf(await invoke('reach_exec', { command, machine }));
    } catch (error) {
        return { state: 'refused', why: refusedOf(error, app) };
    }
}

// invariant: a sign-in is two names and never a command. Done says that Terminal opened, and nothing of who signed in.
async function signIn(machine: string, service: string, app: string): Promise<Opened> {
    try {
        await invoke('reach_sign_in', { machine, service });
        return { state: 'done' };
    } catch (error) {
        return { state: 'refused', why: refusedOf(error, app) };
    }
}

// invariant: the process opens a page of the services alone, which it lists itself: any other address is refused.
async function page(address: string, app: string): Promise<Opened> {
    try {
        await invoke('reach_page', { address });
        return { state: 'done' };
    } catch (error) {
        return { state: 'refused', why: refusedOf(error, app) };
    }
}

// invariant: the process opens a Terminal each time it is asked. While one sign-in of a machine to a service has no
// invariant: answer, asking for it again joins it, wherever it is asked from; once answered it can be asked anew.
export function held(open: Required<Shell>['signIn']): Required<Shell>['signIn'] {
    const opening = new Map<string, Promise<Opened>>();
    return async (machine, service) => {
        const key = JSON.stringify([machine, service]);
        const known = opening.get(key);
        if (known !== undefined) {
            return await known;
        }
        const asked = open(machine, service);
        opening.set(key, asked);
        try {
            return await asked;
        } finally {
            opening.delete(key);
        }
    };
}

/**
 * A machine reached through the bundle's own command line, by the process of the app named `app`: `terminal` opens
 * Terminal on it, and `exec` runs one command there, and `signIn` opens Terminal on the sign-in of a service there;
 * `page` opens the page a sign-in waits at in the browser.
 */
export function machineOf(
    app: string,
): Required<Pick<Shell, 'exec' | 'page' | 'signIn' | 'terminal'>> {
    const signingIn = held(async (machine, service) => await signIn(machine, service, app));
    return {
        exec: async (machine, command) => await exec(machine, command, app),
        page: async (address) => await page(address, app),
        signIn: signingIn,
        terminal: async (machine) => await terminal(machine, app),
    };
}
