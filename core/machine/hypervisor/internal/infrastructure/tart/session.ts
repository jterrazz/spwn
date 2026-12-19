import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Hypervisor, Session, Verification } from '../../../contract/hypervisor.ts';
import { ChangedError, checked } from '../../application/expected.ts';
import { withoutCancel } from './said.ts';

// invariant: only the agent on the expected disk creates the random answer. SSH is told
// only the filename. A machine cloned before the dial can share a host key but lacks the answer.
const issue =
    'umask 077; set -C; /usr/bin/od -An -v -N 32 -t x1 /dev/urandom | /usr/bin/tr -d "[:space:]" > "$1" && /bin/cat "$1"';
const limit = 10_000;

async function entitled(context: Context, opened: Hypervisor, asked: Verification) {
    if (!asked.expected || context.signal.aborted || !(await asked.claimed(context))) {
        throw new ChangedError(asked.name);
    }
    await checked(opened, context, asked, true);
    if (!(await asked.claimed(context)) || context.signal.aborted) {
        throw new ChangedError(asked.name);
    }
}

async function prove(context: Context, opened: Hypervisor, asked: Verification, shell: Session) {
    const { name, expected } = asked;
    const path = `/tmp/spwn-login-${crypto.randomUUID()}`;
    await entitled(context, opened, asked);
    const answer = await opened.exec(context, name, ['/bin/sh', '-c', issue, 'sh', path], {
        within: limit,
        expected,
    });
    if (answer.exit !== 0 || !/^[0-9a-f]{64}$/u.test(answer.output)) {
        throw new ChangedError(name);
    }
    let matched = false;
    try {
        await entitled(context, opened, asked);
        const read = await shell.run(context, ['/bin/cat', path]);
        matched = read.exit === 0 && new TextDecoder().decode(read.output) === answer.output;
    } finally {
        const undo = withoutCancel(context);
        await entitled(undo, opened, asked);
        const removed = await opened.exec(undo, name, ['/bin/rm', path], {
            within: limit,
            expected,
        });
        matched &&= removed.exit === 0;
    }
    if (!matched) {
        throw new ChangedError(name);
    }
}

// invariant: the caller supplies one pinned transport. A refusal invalidates it permanently,
// including for a subsequent cleanup using a fresh context.
export async function verifiedShell(
    context: Context,
    opened: Hypervisor,
    asked: Verification,
): Promise<Session> {
    await entitled(context, opened, asked);
    const shell = await asked.dial(context);
    let closed = false;
    const close = async (): Promise<void> => {
        if (!closed) {
            closed = true;
            await shell.close();
        }
    };
    const check = async (at: Context): Promise<void> => {
        try {
            await entitled(at, opened, asked);
            if (closed) {
                throw new ChangedError(asked.name);
            }
        } catch (error) {
            await close().catch(() => undefined);
            throw error;
        }
    };
    try {
        await prove(context, opened, asked, shell);
        await check(context);
    } catch (error) {
        await close().catch(() => undefined);
        throw error;
    }
    return {
        close,
        run: async (at, words, input) => {
            await check(at);
            try {
                return await shell.run(at, words, input);
            } finally {
                await check(at);
            }
        },
    };
}
