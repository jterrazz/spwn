import { join } from 'node:path';

const [home = ''] = process.argv.slice(2);

// invariant: the Developer ID the owner deposits on the macOS build VM lives in one keychain of its own,
// `~/Library/Keychains/spwn-signing.keychain-db`, opened by a random password kept beside it at mode 0600,
// `~/.config/spwn-signing/keychain-password`, and nowhere else (PLAN-TS amendment 93). An ssh session finds it locked, so
// `make sign` asks this for the identity: it unlocks the keychain for the session and prints the SHA-1 of its Developer
// ID Application identity, or nothing where the keychain is not there; a keychain that opens and holds none is
// refused, so a build that finds it never goes on ad hoc (plan amendment 128 (b)).
async function identity(): Promise<{ readonly refusal?: string; readonly found: string }> {
    if (home === '') {
        return { found: '' };
    }
    const chain = join(home, 'Library/Keychains/spwn-signing.keychain-db');
    const secret = join(home, '.config/spwn-signing/keychain-password');
    if (!Bun.file(chain).size) {
        return { found: '' };
    }
    if (!Bun.file(secret).size) {
        return {
            found: '',
            refusal: `refused: ${chain} is kept without its password, ${secret}, so nothing can be signed by it; the owner's import writes both again`,
        };
    }
    const kept = await Bun.file(secret).text();
    const unlocked = Bun.spawnSync([
        '/usr/bin/security',
        'unlock-keychain',
        '-p',
        kept.trim(),
        chain,
    ]);
    if (unlocked.exitCode !== 0) {
        return { found: '', refusal: `refused: ${chain} does not open with ${secret}` };
    }
    const listed = Bun.spawnSync([
        '/usr/bin/security',
        'find-identity',
        '-p',
        'codesigning',
        chain,
    ]).stdout.toString();
    const match = /\) (?<hash>[0-9A-F]{40}) "Developer ID Application: /u.exec(listed);
    const found = match?.groups?.hash ?? '';
    return found === ''
        ? {
              found,
              refusal: `refused: ${chain} opens and holds no Developer ID Application identity, so nothing is signed rather than signed ad hoc; the owner's import writes it again`,
          }
        : { found };
}

const answered = await identity();
if (answered.refusal !== undefined) {
    process.stderr.write(`${answered.refusal}\n`);
}
process.stdout.write(answered.found === '' ? '' : `${answered.found}\n`);
process.exitCode = answered.refusal === undefined ? 0 : 1;
