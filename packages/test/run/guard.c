// invariant: guard <record> <allowed> <program> [argument]...: the program and every process under it start only what
// `allowed` lists, a file by its path or all of a folder by a path that ends in `/`. Any other start is answered
// EACCES and written to `record`, outside the program under test, so a caller that hides the refusal hides nothing.
// The kernel asks for each start (seccomp user notification), so an absolute path, an interpreter, the native door and
// a child of a child are all asked, and no process under it can take the filter off. A script is asked with the
// interpreter its first line names, which the kernel starts without a second question. What outlives the program is
// still asked for a second, then killed: nothing starts once no one is there to write it down.
// invariant: guard --alone <program> [argument]...: the program starts nothing at all, each start answered EACCES. It
// stands under a guard too, where a second listener could not.
// invariant: guard --unmoved <program> [argument]...: the program is never told that a network of the computer came or
// went: its socket for that news (netlink, route) is refused, and nothing else is. Chromium drops each load that is
// opening its connection when any address changes, one of localhost too, and a container that starts beside changes one.
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <limits.h>
#include <linux/audit.h>
#include <linux/filter.h>
#include <linux/netlink.h>
#include <linux/seccomp.h>
#include <poll.h>
#include <signal.h>
#include <stddef.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/prctl.h>
#include <sys/resource.h>
#include <sys/socket.h>
#include <sys/syscall.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

#if defined(__aarch64__)
#define ARCH AUDIT_ARCH_AARCH64
#elif defined(__x86_64__)
#define ARCH AUDIT_ARCH_X86_64
#else
#error "the guard knows aarch64 and x86_64"
#endif

static char allowed[512][PATH_MAX];
static int count;

static void fail(const char *what) {
    fprintf(stderr, "guard: %s: %s\n", what, strerror(errno));
    exit(126);
}

static void read_allowed(const char *path) {
    FILE *file = fopen(path, "re");
    if (!file) fail(path);
    while (count < 512 && fgets(allowed[count], PATH_MAX, file)) {
        allowed[count][strcspn(allowed[count], "\n")] = 0;
        if (allowed[count][0] == '/') count++;
    }
    fclose(file);
}

static int listed(const char *path) {
    for (int i = 0; i < count; i++) {
        size_t size = strlen(allowed[i]);
        if (allowed[i][size - 1] == '/' ? strncmp(path, allowed[i], size) == 0 : strcmp(path, allowed[i]) == 0) return 1;
    }
    return 0;
}

// value: the path a process asked to start, from the root; empty when its memory cannot be read.
static void asked_path(const struct seccomp_notif *asked, char *path) {
    int at = asked->data.nr == __NR_execveat;
    int from = at ? (int)asked->data.args[0] : AT_FDCWD;
    char name[64], word[PATH_MAX] = {0}, base[PATH_MAX] = {0};
    path[0] = 0;
    snprintf(name, sizeof name, "/proc/%d/mem", asked->pid);
    int memory = open(name, O_RDONLY | O_CLOEXEC);
    if (memory < 0) return;
    unsigned long where = asked->data.args[at ? 1 : 0];
    size_t got = 0;
    // invariant: read to the end of a page at a time: the page after the word may not be there.
    while (got < sizeof word - 1 && !memchr(word, 0, got)) {
        size_t left = 4096 - (where + got) % 4096;
        if (left > sizeof word - 1 - got) left = sizeof word - 1 - got;
        ssize_t part = pread(memory, word + got, left, (off_t)(where + got));
        if (part <= 0) break;
        got += (size_t)part;
    }
    close(memory);
    if (got == 0) return;
    if (word[0] == '/') {
        strcpy(path, word);
        return;
    }
    if (from == AT_FDCWD) snprintf(name, sizeof name, "/proc/%d/cwd", asked->pid);
    else snprintf(name, sizeof name, "/proc/%d/fd/%d", asked->pid, from);
    if (readlink(name, base, sizeof base - 1) <= 0) return;
    if (word[0] == 0) strcpy(path, base);
    else if (strlen(base) + strlen(word) + 2 < PATH_MAX) strcat(strcat(strcpy(path, base), "/"), word);
}

// value: whether a file is allowed: by its own name in its real folder, or by the file its links end at. One that is
// not there is left to the kernel, which answers that it is not there.
static int may_file(const char *path) {
    char folder[PATH_MAX], real[PATH_MAX], named[PATH_MAX * 2];
    if (path[0] == 0) return 0;
    if (!realpath(path, real)) return errno == ENOENT || errno == ENOTDIR;
    if (listed(real)) return 1;
    strcpy(folder, path);
    char *last = strrchr(folder, '/');
    *last = 0;
    char resolved[PATH_MAX];
    if (!realpath(folder[0] ? folder : "/", resolved)) return 0;
    snprintf(named, sizeof named, "%s/%s", resolved, last + 1);
    // invariant: a link in a folder of the story never lends its name to a program of the computer.
    for (int i = 0; i < count; i++)
        if (allowed[i][strlen(allowed[i]) - 1] != '/' && strcmp(named, allowed[i]) == 0) return 1;
    return 0;
}

// value: the interpreter the first line of a file names, from the root: 1 when it names one, 0 when it names none, -1
// when the file is there and cannot be read.
static int interpreter(const char *path, pid_t pid, char *named) {
    char line[257] = {0}, name[64], base[PATH_MAX] = {0};
    int file = open(path, O_RDONLY | O_CLOEXEC | O_NONBLOCK);
    if (file < 0) return errno == ENOENT || errno == ENOTDIR ? 0 : -1;
    ssize_t got = read(file, line, sizeof line - 1);
    close(file);
    if (got < 3 || line[0] != '#' || line[1] != '!') return 0;
    char *word = line + 2 + strspn(line + 2, " \t");
    word[strcspn(word, " \t\r\n")] = 0;
    if (word[0] == 0) return 0;
    snprintf(name, sizeof name, "/proc/%d/cwd", pid);
    if (word[0] != '/' && readlink(name, base, sizeof base - 1) <= 0) return -1;
    return snprintf(named, PATH_MAX, "%s%s%s", base, word[0] == '/' ? "" : "/", word) < PATH_MAX ? 1 : -1;
}

// invariant: a start is allowed when its file is, and each interpreter it leads to, as deep as the kernel follows them.
// `path` ends as the one that was refused.
static int may(char *path, pid_t pid) {
    for (int deep = 0; deep < 6; deep++) {
        char next[PATH_MAX];
        if (!may_file(path)) return 0;
        int named = interpreter(path, pid, next);
        if (named <= 0) return named == 0;
        strcpy(path, next);
    }
    return 1;
}

static void write_down(const char *record, const char *path, pid_t pid) {
    char name[64], line[PATH_MAX + 1024], by[512] = {0};
    snprintf(name, sizeof name, "/proc/%d/cmdline", pid);
    int file = open(name, O_RDONLY | O_CLOEXEC);
    ssize_t got = file < 0 ? 0 : read(file, by, sizeof by - 1);
    if (file >= 0) close(file);
    for (ssize_t i = 0; i < got - 1; i++)
        if (by[i] == 0 || by[i] == '\n') by[i] = ' ';
    int size = snprintf(line, sizeof line, "%s asked by %s\n", path[0] ? path : "an unread path", by);
    int out = open(record, O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC, 0600);
    if (out < 0 || write(out, line, (size_t)size) != size) fail(record);
    close(out);
}

static void hand(int to, int fd) {
    char byte = 0, room[CMSG_SPACE(sizeof(int))] = {0};
    struct iovec data = {&byte, 1};
    struct msghdr message = {.msg_iov = &data, .msg_iovlen = 1, .msg_control = room, .msg_controllen = sizeof room};
    struct cmsghdr *held = CMSG_FIRSTHDR(&message);
    held->cmsg_level = SOL_SOCKET;
    held->cmsg_type = SCM_RIGHTS;
    held->cmsg_len = CMSG_LEN(sizeof(int));
    memcpy(CMSG_DATA(held), &fd, sizeof fd);
    if (sendmsg(to, &message, 0) != 1) fail("sendmsg");
}

static int handed(int from) {
    char byte, room[CMSG_SPACE(sizeof(int))];
    struct iovec data = {&byte, 1};
    struct msghdr message = {.msg_iov = &data, .msg_iovlen = 1, .msg_control = room, .msg_controllen = sizeof room};
    if (recvmsg(from, &message, MSG_CMSG_CLOEXEC) != 1 || !CMSG_FIRSTHDR(&message)) return -1;
    int fd;
    memcpy(&fd, CMSG_DATA(CMSG_FIRSTHDR(&message)), sizeof fd);
    return fd;
}

static void start(int to, char **argv) {
    struct sock_filter filter[] = {
        BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, arch)),
        BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, ARCH, 1, 0),
        BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_KILL_PROCESS),
        BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, nr)),
        BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, __NR_execve, 1, 0),
        BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, __NR_execveat, 0, 1),
        BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_USER_NOTIF),
        BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ALLOW),
    };
    struct sock_fprog program = {sizeof filter / sizeof *filter, filter};
    if (prctl(PR_SET_PDEATHSIG, SIGKILL) || prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0)) fail("prctl");
    int listener = (int)syscall(__NR_seccomp, SECCOMP_SET_MODE_FILTER, SECCOMP_FILTER_FLAG_NEW_LISTENER, &program);
    if (listener < 0) fail("seccomp");
    hand(to, listener);
    close(listener);
    close(to);
    execv(argv[0], argv);
    fail(argv[0]);
}

static int alone(char **argv) {
    unsigned long own = (unsigned long)argv[0];
    struct sock_filter filter[] = {
        BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, arch)),
        BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, ARCH, 1, 0),
        BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_KILL_PROCESS),
        BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, nr)),
        BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, __NR_execve, 6, 0),
        BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, __NR_execveat, 0, 4),
        // value: the one start left is this one, told by where its path stands in this process and in no other.
        BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, args[1])),
        BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, (unsigned)own, 0, 3),
        BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, args[1]) + 4),
        BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, (unsigned)(own >> 32), 0, 1),
        BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ALLOW),
        BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ERRNO | EACCES),
    };
    struct sock_fprog program = {sizeof filter / sizeof *filter, filter};
    extern char **environ;
    if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0) || prctl(PR_SET_SECCOMP, SECCOMP_MODE_FILTER, &program)) fail("prctl");
    syscall(__NR_execveat, AT_FDCWD, argv[0], argv, environ, 0);
    fail(argv[0]);
    return 126;
}

static int unmoved(char **argv) {
    struct sock_filter filter[] = {
        BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, arch)),
        BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, ARCH, 1, 0),
        BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_KILL_PROCESS),
        BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, nr)),
        BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, __NR_socket, 0, 5),
        BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, args[0])),
        BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, AF_NETLINK, 0, 3),
        BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, args[2])),
        BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, NETLINK_ROUTE, 0, 1),
        BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ERRNO | EAFNOSUPPORT),
        BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ALLOW),
    };
    struct sock_fprog program = {sizeof filter / sizeof *filter, filter};
    if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0) || prctl(PR_SET_SECCOMP, SECCOMP_MODE_FILTER, &program)) fail("prctl");
    execvp(argv[0], argv);
    fail(argv[0]);
    return 126;
}

// value: whether the program ended, its status kept; every orphan that ended is let go on the way.
static int ended(pid_t child, int *status) {
    int each;
    for (pid_t one = waitpid(-1, &each, WNOHANG); one > 0; one = waitpid(-1, &each, WNOHANG))
        if (one == child) {
            *status = each;
            return 1;
        }
    return 0;
}

static void answer(int listener, const char *record) {
    struct pollfd waiting = {listener, POLLIN, 0};
    if (poll(&waiting, 1, 20) <= 0) return;
    if (!(waiting.revents & POLLIN)) {
        usleep(1000);
        return;
    }
    struct seccomp_notif asked = {0};
    if (ioctl(listener, SECCOMP_IOCTL_NOTIF_RECV, &asked)) return;
    char path[PATH_MAX];
    asked_path(&asked, path);
    // invariant: a process killed while it was read says nothing of what it asked.
    if (ioctl(listener, SECCOMP_IOCTL_NOTIF_ID_VALID, &asked.id)) return;
    struct seccomp_notif_resp told = {.id = asked.id};
    if (may(path, asked.pid)) {
        told.flags = SECCOMP_USER_NOTIF_FLAG_CONTINUE;
    } else {
        write_down(record, path, asked.pid);
        told.error = -EACCES;
    }
    ioctl(listener, SECCOMP_IOCTL_NOTIF_SEND, &told);
}

static double now(void) {
    struct timespec at;
    clock_gettime(CLOCK_MONOTONIC, &at);
    return (double)at.tv_sec + (double)at.tv_nsec / 1e9;
}

static void kill_left(void) {
    char name[64];
    snprintf(name, sizeof name, "/proc/self/task/%d/children", getpid());
    FILE *file = fopen(name, "re");
    int pid;
    while (file && fscanf(file, "%d", &pid) == 1) kill(pid, SIGKILL);
    if (file) fclose(file);
}

// invariant: each process that outlived the program is asked as before for a second, then killed with what it leaves;
// one that cannot be killed keeps no one waiting, and the kernel refuses what it starts next.
static void outlive(int listener, const char *record) {
    for (double since = now(); now() - since < 5;) {
        pid_t one;
        while ((one = waitpid(-1, NULL, WNOHANG)) > 0) continue;
        if (one < 0) return;
        if (now() - since > 1) kill_left();
        answer(listener, record);
    }
}

int main(int argc, char **argv) {
    if (argc > 2 && strcmp(argv[1], "--alone") == 0) return alone(argv + 2);
    if (argc > 2 && strcmp(argv[1], "--unmoved") == 0) return unmoved(argv + 2);
    if (argc < 4) return 126;
    read_allowed(argv[2]);
    int ends[2], status = 0;
    // invariant: an orphan of the program stays below the guard, which else may not read what it asks to start.
    if (prctl(PR_SET_CHILD_SUBREAPER, 1, 0, 0, 0)) fail("prctl");
    if (socketpair(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0, ends)) fail("socketpair");
    pid_t child = fork();
    if (child < 0) fail("fork");
    if (child == 0) start(ends[1], argv + 3);
    close(ends[1]);
    // invariant: a signal of the terminal reaches the program itself, in the same group; the guard outlasts it.
    signal(SIGINT, SIG_IGN);
    signal(SIGTERM, SIG_IGN);
    signal(SIGHUP, SIG_IGN);
    int listener = handed(ends[0]);
    while (!ended(child, &status)) answer(listener, argv[1]);
    outlive(listener, argv[1]);
    if (WIFSIGNALED(status)) {
        struct rlimit none = {0, 0};
        setrlimit(RLIMIT_CORE, &none);
        signal(WTERMSIG(status), SIG_DFL);
        raise(WTERMSIG(status));
    }
    return WEXITSTATUS(status);
}
