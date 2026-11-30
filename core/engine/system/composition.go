package system

import (
	"context"
	"io"
	"os"
	"syscall"

	"spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/system/internal/application"
	"spwn.sh/core/engine/system/internal/infrastructure/local"
	"spwn.sh/core/engine/system/internal/infrastructure/root"
)

// value: the programs of this computer, run through the one door.
func Programs() contract.Runner {
	return local.Runner{}
}

// value: the programs of this computer run at the terminal of this process, through the one door.
func Terminal() contract.Attended {
	return local.Attended{In: os.Stdin, Out: os.Stdout, Err: os.Stderr}
}

// value: the programs installed on this computer, read through the one door and never run by it.
func Installs() contract.Installs {
	return local.Installs{}
}

// value: the sessions of the terminals of this computer, read through the one door.
func Sessions() contract.Sessions {
	return local.Sessions{}
}

// value: the files of this computer below root, read and written through the one door; a root that is a link holds
// the folder it names, resolved once, here.
func Folder(root string) (contract.Files, error) {
	return local.Open(root)
}

// value: the home the system's list of users gives the account this process runs as, whatever HOME says;
// empty when the directory names none.
func Account() string {
	return local.Account()
}

// value: whether something answers on the local socket at path, asked through the one door, which writes nothing to
// it and never waits.
func Answers(path string) bool {
	return local.Answers(path)
}

// value: the user the peer of a local socket runs as, as the kernel says it through the one door; an error when the
// kernel says none.
func Peer(raw syscall.RawConn) (int, error) {
	return local.Peer(raw)
}

// value: root in a guest, by `sudo -n` over the machine's own run, only where the record the host keeps of the
// machine says Spwn made it.
func Guest(name string, made bool, run func(ctx context.Context, argv []string) (contract.Ran, error)) contract.RootPort {
	return root.Guest{Name: name, Made: made, Run: run}
}

// value: root on this host, one authorization per plan asked through the program askpass names, held by the child
// `internal root-plan` of this same program, started for that plan alone.
func Host(askpass string) contract.RootPort {
	return root.Host{Start: root.Spawn, Askpass: askpass}
}

// value: the child of one plan, as the engine holds it.
type Child = root.Child

// value: root on a host whose child of a plan start starts.
func HostOf(start func(ctx context.Context) (Child, error), askpass string) contract.RootPort {
	return root.Host{Start: start, Askpass: askpass}
}

// value: the process `internal root-plan` of this computer: the child of one plan, reading the engine on in and
// answering on out, which gives the rights back however it ends, a signal included.
func RootPlan(in io.Reader, out io.Writer) error {
	return root.Process(context.Background(), local.Runner{}, in, out, root.Signals())
}

// value: the child of one plan over programs, ended by what signals says.
func ServeRoot(ctx context.Context, programs contract.Runner, in io.Reader, out io.Writer, signals <-chan os.Signal) error {
	return root.Process(ctx, programs, in, out, signals)
}

// value: gives back whatever rights of an administrator the user holds on this computer, which the engine does once
// when it starts, for a child of a plan that was killed before its end.
func ForgetRoot(ctx context.Context) error {
	return root.Forget(ctx, local.Runner{})
}

// value: whether a program reaches root by itself, which only an admin step may run, through `RootPort`.
func Escalates(program string) bool {
	return root.Escalates(program)
}

// value: the words of a command that is no admin step, confined on a Mac by macOS's own sandbox so that nothing it
// starts reaches root or draws a password dialog: `/usr/bin/sandbox-exec` and its profile before them.
func Confined(argv []string) []string {
	return root.Confined(argv)
}

// value: files that are only read, as the files of a machine the released Spwn runs: every write is refused,
// naming the machine.
func ReadOnly(files contract.Files, machine string) contract.Files {
	return application.ReadOnly{Files: files, Of: machine}
}

// value: git, run by the runner it is handed as a typed program: found on path, with home as its home, never looking
// for a repository above ceiling, the folder of its copies, and none of the owner's configuration, hooks or prompts.
func Git(runner contract.Runner, path, home, ceiling string) contract.Git {
	return application.Git{Runner: runner, Path: path, Home: home, Ceiling: ceiling}
}

// value: codesign of macOS, run by the runner it is handed as a typed program: the signature of code verified
// strictly, then its team read.
func Codesign(runner contract.Runner) contract.Signatures {
	return application.Codesign{Runner: runner}
}
