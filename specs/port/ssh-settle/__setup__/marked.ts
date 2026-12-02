import { onGuest, refusal } from './arranged.ts';

// value: the first thing `run.sh` asks, before it starts a container or an sshd: whether the guest says it is a
// throwaway one, in the words the kit's `guest` reads, and the exit 2 of a refusal when it does not.
if (!onGuest()) {
    process.stderr.write(`${refusal}\n`);
    process.exitCode = 2;
}
