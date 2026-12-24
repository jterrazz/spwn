import { plugins, scriptsOf, textOf } from './store.ts';

// value: the programs of a bare ubuntu:24.04, as `ls /usr/bin /usr/sbin` says them in the image
// ubuntu@sha256:b70dd3c4c01054b2d52f59986b17a9b070612a0a8eee1bc8a8dde885bd120e18, for arm64, and what its systemd and its
// AppArmor add on a machine that starts, which a container has not.
const image = `
[ add-shell addpart agetty apt apt-cache apt-cdrom apt-config apt-get apt-key apt-mark arch awk b2sum
badblocks base32 base64 basename basenc bash bashbug blkdiscard blkid blkzone blockdev captoinfo cat chage
chattr chcon chcpu chfn chgpasswd chgrp chmem chmod choom chown chpasswd chroot chrt chsh cksum clear
clear_console cmp comm cp cpgr cppw csplit ctrlaltdel cut dash date dd deb-systemd-helper deb-systemd-invoke
debconf debconf-apt-progress debconf-communicate debconf-copydb debconf-escape debconf-set-selections
debconf-show debugfs delpart df diff diff3 dir dircolors dirname dmesg dnsdomainname domainname dpkg dpkg-deb
dpkg-divert dpkg-maintscript-helper dpkg-preconfigure dpkg-query dpkg-realpath dpkg-reconfigure dpkg-split
dpkg-statoverride dpkg-trigger du dumpe2fs e2freefrag e2fsck e2image e2label e2mmpstatus e2scrub e2scrub_all
e2undo e4crypt e4defrag echo egrep env expand expiry expr factor faillock faillog fallocate false fgrep
filefrag find findfs findmnt flock fmt fold free fsck fsck.cramfs fsck.ext2 fsck.ext3 fsck.ext4 fsck.minix
fsfreeze fstab-decode fstrim getconf getent getopt getty gpasswd gpgv grep groupadd groupdel groupmems
groupmod groups grpck grpconv grpunconv gunzip gzexe gzip hardlink head hostid hostname iconv iconvconfig id
infocmp infotocap initctl install installkernel invoke-rc.d ionice ipcmk ipcrm ipcs ischroot isosize join
kill killall5 last lastb lastlog ld.so ldattach ldconfig ldconfig.real ldd link linux32 linux64 ln locale
locale-check localedef logger login logname logsave losetup ls lsattr lsblk lscpu lsipc lslocks lslogins
lsmem lsns man mawk mcookie md5sum md5sum.textutils mesg mkdir mke2fs mkfifo mkfs mkfs.bfs mkfs.cramfs
mkfs.ext2 mkfs.ext3 mkfs.ext4 mkfs.minix mkhomedir_helper mklost+found mknod mkswap mktemp more mount
mountpoint mv namei nawk newgrp newusers nice nisdomainname nl nohup nologin nproc nsenter numfmt od pager
pam-auth-update pam_extrausers_chkpwd pam_extrausers_update pam_getenv pam_namespace_helper
pam_timestamp_check partx passwd paste pathchk perl perl5.38.2 pgrep pidof pidwait pinky pivot_root pkill
pldd pmap policy-rc.d pr printenv printf prlimit ps ptx pwck pwconv pwd pwdx pwhistory_helper pwunconv rbash
readlink readprofile realpath remove-shell rename.ul renice reset resize2fs resizepart rev rgrep rm rmdir rmt
rmt-tar rtcwake run-parts runcon runuser savelog script scriptlive scriptreplay sdiff sed select-editor
sensible-browser sensible-editor sensible-pager sensible-terminal seq service setarch setpriv setsid setterm
sg sh sha1sum sha224sum sha256sum sha384sum sha512sum shadowconfig shred shuf skill slabtop sleep snice sort
split start-stop-daemon stat stdbuf stty su sulogin sum swaplabel swapoff swapon switch_root sync sysctl tabs
tac tail tar tarcat taskset tee tempfile test tic timeout tload toe top touch tput tr true truncate tset
tsort tty tune2fs tzselect uclampset umount uname uncompress unexpand uniq unix_chkpwd unix_update unlink
unminimize unshare update-alternatives update-passwd update-rc.d update-shells uptime useradd userdel usermod
users utmpdump vdir vigr vipw vmstat w wall watch wc wdctl whereis which which.debianutils who whoami wipefs
xargs yes ypdomainname zcat zcmp zdiff zdump zegrep zfgrep zforce zgrep zic zless zmore znew zramctl
`;

const started = ['apparmor_parser', 'systemctl', 'timedatectl'];

const ubuntu: ReadonlySet<string> = new Set([
    ...image.split(/\s+/u).filter((name) => name !== ''),
    ...started,
]);

// value: the commands of the packages whose plugin names none, or not all.
const packaged: ReadonlyMap<string, readonly string[]> = new Map([
    ['fonts', ['fc-list']],
    ['node', ['npm', 'npx']],
    ['office-python', ['python3']],
    ['chart-python', ['python3']],
]);

const providedBy = (names: Iterable<string>): ReadonlySet<string> =>
    new Set(
        [...names].flatMap((name) => [
            ...(plugins.get(name)?.provides ?? []),
            ...(packaged.get(name) ?? []),
            ...scriptsOf(name).flatMap(
                (one) =>
                    /^names='(?<names>.+)'$/mu.exec(textOf(name, one))?.groups?.names?.split(' ') ??
                    [],
            ),
        ]),
    );

// value: the arms of the job's own check, each the test of one tool a role brings.
export const checker = textOf('job-workspace', scriptsOf('job-workspace')[0] ?? {});
export const arms = new Map([
    // value: the test of a sign-in, which is the first branch of the script.
    [
        'claude-auth',
        /^if \[ "\$\{1-\}" = claude-auth \]; then\n(?<arm>.*?)^elif /msu.exec(checker)?.groups
            ?.arm ?? '',
    ],
    ...[...checker.matchAll(/^ {8}(?<name>[a-z-]+)\)(?<arm>.*?);;$/gmsu)].map(
        ({ groups }) => [groups?.name ?? '', groups?.arm ?? ''] as const,
    ),
]);

// value: the programs of a list a bare Ubuntu lacks, and nothing given brings.
export const lacking = (called: Iterable<string>, names: Iterable<string>): readonly string[] => {
    const brought = providedBy(names);
    return [...called].filter((one) => !ubuntu.has(one) && !brought.has(one)).toSorted();
};
