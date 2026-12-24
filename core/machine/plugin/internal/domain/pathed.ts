// value: the folders a step of Spwn's own finds its programs in, never the ones of the person's PATH: the system's first,
// then the fixed ones of the package managers, for a program the system lacks, as `jq` on most guests. No folder of the
// home is one of them, so a `git` or a `curl` a person keeps there never runs in the system's place.
const folders = [
    '/usr/bin',
    '/bin',
    '/usr/sbin',
    '/sbin',
    '/opt/homebrew/bin',
    '/home/linuxbrew/.linuxbrew/bin',
    '/usr/local/bin',
].join(':');

// value: the first line of a script Spwn writes and runs. A script of a plugin has none: it keeps the person's PATH, and
// so does a script that runs a manager of theirs.
export const ownPath = `PATH=${folders}; export PATH`;

// value: the system's programs a read or a step of Spwn's own opens with: what sets the language of a command, and what
// apt and dpkg answer by.
export const env = '/usr/bin/env';
export const aptGet = '/usr/bin/apt-get';
export const aptMark = '/usr/bin/apt-mark';
export const aptCache = '/usr/bin/apt-cache';
export const dpkgQuery = '/usr/bin/dpkg-query';

// value: the system's curl, which fetches what Spwn reads itself: every Mac holds it there, and Debian installs it there.
export const curl = '/usr/bin/curl';
