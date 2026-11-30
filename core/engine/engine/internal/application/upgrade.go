package application

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"path"
	"strconv"
	"strings"

	"spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/engine/engine/internal/application/gateway"
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

// value: the version a build of the sources says it is.
const Dev = "dev"

// value: the most bytes an archive of the app may hold, fetched or unpacked.
const mostArchive = 1 << 30

var unpacked = system.Bounds{Most: mostArchive, MostEach: 512 << 20, Entries: 100_000}

// value: where the program is installed, and how it learns of a newer version: the version it was built as, the page
// of releases, whether it may ask that page, the folder that holds the app with its path, the app's name there, the
// program inside it, and the door its hello is run through. No folder is a program that runs from no app.
type Install struct {
	Version  string
	Releases gateway.Releases
	Ask      bool
	Apps     system.Files
	At       string
	App      string
	Program  string
	Mac      system.Runner
	// value: the signatures of the apps, read before a new app takes the place of the one that runs; none refuses
	// every swap.
	Signatures system.Signatures
	// value: the vault's forgetting of every item of the program's service in the keychain, which an uninstall asks,
	// with how many went; the vault is the one part that reaches the keychain.
	Forget func(ctx context.Context) (int, error)
	// value: Spwn's block taken back from the owner's ssh configuration, which an uninstall asks of the machines, and
	// that configuration's whole path in his home; none takes back nothing.
	Unled func(ctx context.Context) error
	His   string
	// value: the folder `.local` of the home, by its path, where the command's link, the state and the data lie,
	// opened as an uninstall runs; none when the home gives none.
	Local func() (system.Files, error)
	Home  string
	// value: one ask of the page of releases at a time, whoever asks: the one seat of a channel of one, taken by the
	// ask that runs; an ask that waits for it may be cut short by its context.
	Asking chan struct{}
}

// invariant: a build of the sources asks nothing; a line that is neither stable nor beta, or asking turned off in the
// configuration, is refused before anything is asked. One ask runs at a time, from the ask to the end of the swap. The
// versions are compared as semantic versions, a pre-release below its release. An ask cut short by its context says
// so, never that the page did not answer. Only a newer version is installed, and only by an act: while a second app
// lies beside the app, from a trial or a swap that did not finish, nothing is fetched. The archive's sum is held to
// the one its page names, it lands beside the app, takes the app's place in one exchange, and must answer its
// version there, or the exchange is made again and the app before is back. The app before is kept beside it, and the
// engine asked to open on trial on the new program once the call has answered: once the new engine answered its
// first hello, the app before is kept as the one build before, a way back, and put back in its place when none comes.
func (e Engine) Upgrade(ctx context.Context, in contract.UpgradeInput) (contract.Upgrade, error) {
	install := e.Install
	if install.Version == Dev || install.Version == "" {
		return contract.Upgrade{}, contract.DevBuild.Of(install.Version)
	}
	channel := in.Channel
	if channel == "" {
		channel = "stable"
	}
	if channel != "stable" && channel != "beta" {
		return contract.Upgrade{}, contract.BadChannel.Of(channel)
	}
	if !install.Ask || install.Releases == nil {
		return contract.Upgrade{}, contract.AskingOff.Of("upgrade.ask")
	}
	select {
	case install.Asking <- struct{}{}:
		defer func() { <-install.Asking }()
	case <-ctx.Done():
		return contract.Upgrade{}, contract.AskCut.Because(channel, ctx.Err())
	}
	latest, err := install.Releases.Latest(ctx, channel)
	if err != nil {
		return contract.Upgrade{}, asked(ctx, channel, err)
	}
	current, newest := install.Version, strings.TrimPrefix(latest.Version, "v")
	order, ok := compared(newest, current)
	if !ok {
		return contract.Upgrade{}, contract.ReleasesUnread.Of(latest.Version + " beside " + current)
	}
	found := contract.Upgrade{Current: current, Latest: newest, Newer: order > 0}
	if in.Check != "" || !found.Newer {
		return found, nil
	}
	if install.Apps == nil {
		return contract.Upgrade{}, contract.NotInstalled.Of(current)
	}
	staged := "." + install.App + ".next"
	if _, err := install.Apps.List(ctx, staged); !is(err, system.NoFolder) {
		return contract.Upgrade{}, contract.Unfinished.Of(path.Join(install.At, staged))
	}
	archive, err := install.Releases.Fetch(ctx, latest, mostArchive)
	if err != nil {
		return contract.Upgrade{}, asked(ctx, newest, err)
	}
	sum := sha256.Sum256(archive)
	if hex.EncodeToString(sum[:]) != strings.ToLower(latest.Sum) {
		return contract.Upgrade{}, contract.Unverified.Of(newest)
	}
	if err := install.Apps.Unpack(ctx, archive, staged, unpacked); err != nil {
		return contract.Upgrade{}, contract.Unverified.Because(newest, err)
	}
	if err := install.signed(ctx, staged); err != nil {
		_ = install.Apps.Discard(ctx, staged)
		return contract.Upgrade{}, contract.Unsigned.Because(newest, err)
	}
	if err := install.Apps.Exchange(ctx, install.App, staged); err != nil {
		_ = install.Apps.Discard(ctx, staged)
		return contract.Upgrade{}, contract.RolledBack.Because(newest, err)
	}
	if said, err := install.hello(ctx, newest); said != "" || err != nil {
		if err != nil {
			said = err.Error()
		}
		if back := install.back(ctx, staged); back != nil {
			return contract.Upgrade{}, back
		}
		return contract.Upgrade{}, contract.RolledBack.Of(newest + ": " + said)
	}
	e.Process.Try(Trial{
		Version: newest,
		Kept:    func(ctx context.Context) error { return install.keep(ctx, staged) },
		Back:    func(ctx context.Context) error { return install.back(ctx, staged) },
	})
	found.Installed = true
	return found, nil
}

type Trial = gateway.Trial

// invariant: the app unpacked holds under a strict check of its signature, and names the team the app that runs
// names; an app that runs with no team, or no signatures to read, lets no app take its place.
func (i Install) signed(ctx context.Context, staged string) error {
	if i.Signatures == nil {
		return system.Unsigned.Of(path.Join(i.At, staged) + ": no signature can be read on this computer")
	}
	running, err := i.Signatures.Team(ctx, path.Join(i.At, i.App))
	if err != nil {
		return err
	}
	fetched, err := i.Signatures.Team(ctx, path.Join(i.At, staged))
	if err != nil {
		return err
	}
	if fetched != running {
		return system.Unsigned.Of(path.Join(i.At, staged) + ": it is signed by the team " + fetched + ", and the app that runs by " + running)
	}
	return nil
}

// value: the name the one build before the app is kept under, beside it: `.Spwn Next.app.prev`.
func before(app string) string { return "." + app + ".prev" }

// invariant: exactly one build before is kept, beside the app: the build the new engine replaced takes the place of
// the one kept by the upgrade before, in one exchange with the staged name, and what that name then holds is
// discarded. A folder is made at the kept name first when none is there, so the exchange always has two names. Only
// names of the app's own are reached; another app of the folder, the released Spwn's first, never is.
func (i Install) keep(ctx context.Context, staged string) error {
	kept := before(i.App)
	if err := i.Apps.Make(ctx, kept); err != nil {
		return err
	}
	if err := i.Apps.Exchange(ctx, staged, kept); err != nil {
		return err
	}
	return i.Apps.Discard(ctx, staged)
}

// invariant: the build before, beside the app under the staged name, is put back in the app's place in one exchange,
// then the new one discarded. An exchange back that fails is said as failed, never as rolled back, with the name the
// build before lies under; the new one stays in place, and both stay where they are.
func (i Install) back(ctx context.Context, staged string) error {
	if err := i.Apps.Exchange(ctx, i.App, staged); err != nil {
		return contract.RollbackFailed.Because(path.Join(i.At, staged), err)
	}
	if err := i.Apps.Discard(ctx, staged); err != nil {
		return contract.RolledBack.Because("the new version is left beside it: "+path.Join(i.At, staged), err)
	}
	return nil
}

// invariant: the plan of an upgrade is the upgrade said in its order, with the one folder it replaces; nothing is
// asked of the page of releases to say it.
func (e Engine) UpgradePlan(_ context.Context, in contract.UpgradeInput) (call.Plan, error) {
	if in.Check != "" {
		return call.Plan{Steps: []string{"ask the page of releases for the newest version of the line, and install nothing"}, Writes: []string{}}, nil
	}
	plan := call.Plan{Steps: []string{
		"ask the page of releases for the newest version of the line; stop when it is not newer than this one",
		"refuse while a second app lies beside the app, from a swap that did not finish",
		"fetch its archive, and hold its sum to the one the page names",
		"unpack it beside the app, and hold its signature, checked strictly, to the team of the app that runs",
		"exchange the two in one step",
		"ask the new program its version in its place; when it does not answer it, exchange them back",
		"open Spwn again on the new program, the machines that run still running, and keep the app before beside it",
		"keep the app before as the one build before, in the place of the one kept until then, once the new engine answers its first hello; when none comes, exchange them back and open Spwn again on the app before",
	}, Writes: []string{}}
	if e.Install.Apps != nil {
		plan.Writes = append(plan.Writes, path.Join(e.Install.At, e.Install.App), path.Join(e.Install.At, before(e.Install.App)))
	}
	return plan, nil
}

// invariant: the hello is the program in its place, asked its version with nothing of the engine's environment, and
// answering the version it was fetched as.
func (i Install) hello(ctx context.Context, version string) (string, error) {
	program := path.Join(i.At, i.App, i.Program)
	ran, err := i.Mac.Run(ctx, system.Command{Program: program, Args: []string{"--version"}, Env: []string{}, Most: 4096})
	switch {
	case err != nil:
		return "", err
	case ran.Exit != 0:
		return "the program in its place exited " + strconv.Itoa(ran.Exit), nil
	case strings.TrimPrefix(strings.TrimSpace(ran.Output), "v") != version:
		return "the program in its place says it is " + strings.TrimSpace(ran.Output), nil
	}
	return "", nil
}

// value: a failed ask in the words of the call: cut short by its context, or the page that did not answer.
func asked(ctx context.Context, subject string, err error) error {
	if ctx.Err() != nil {
		return contract.AskCut.Because(subject, ctx.Err())
	}
	return contract.ReleasesUnread.Because(subject, err)
}

// value: the order of two semantic versions, above zero when the first is newer; false when either is no version of
// three numbers.
func compared(one, other string) (int, bool) {
	a, ok := parsed(one)
	b, also := parsed(other)
	if !ok || !also {
		return 0, false
	}
	for i := range 3 {
		if a.numbers[i] != b.numbers[i] {
			return a.numbers[i] - b.numbers[i], true
		}
	}
	switch {
	case a.pre == b.pre:
		return 0, true
	case a.pre == "":
		return 1, true
	case b.pre == "":
		return -1, true
	}
	return preceded(strings.Split(a.pre, "."), strings.Split(b.pre, ".")), true
}

// invariant: two pre-releases are ordered one dotted part at a time: two parts of digits by their numbers, a part of
// digits below a part of letters, two parts of letters as their bytes; when one list begins the other, the shorter
// is below.
func preceded(one, other []string) int {
	for i := range min(len(one), len(other)) {
		a, aNumber := numbered(one[i])
		b, bNumber := numbered(other[i])
		switch {
		case aNumber && bNumber && a != b:
			return a - b
		case aNumber && !bNumber:
			return -1
		case !aNumber && bNumber:
			return 1
		case !aNumber && !bNumber && one[i] != other[i]:
			return strings.Compare(one[i], other[i])
		}
	}
	return len(one) - len(other)
}

func numbered(part string) (int, bool) {
	if part == "" || strings.Trim(part, "0123456789") != "" {
		return 0, false
	}
	n, err := strconv.Atoi(part)
	return n, err == nil
}

type version struct {
	numbers [3]int
	pre     string
}

func parsed(said string) (version, bool) {
	built, _, _ := strings.Cut(strings.TrimPrefix(said, "v"), "+")
	core, pre, _ := strings.Cut(built, "-")
	parts := strings.Split(core, ".")
	if len(parts) != 3 {
		return version{}, false
	}
	var v version
	for i, part := range parts {
		n, err := strconv.Atoi(part)
		if err != nil || n < 0 {
			return version{}, false
		}
		v.numbers[i] = n
	}
	v.pre = pre
	return v, true
}

func is(err error, mode failure.Mode) bool {
	var failed *failure.Error
	return errors.As(err, &failed) && failed.Mode.Code == mode.Code
}
