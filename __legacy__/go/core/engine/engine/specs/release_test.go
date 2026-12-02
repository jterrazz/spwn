package specs_test

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"testing/synctest"
	"time"

	"spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/engine/specs/fake"
	doors "spwn.sh/core/engine/system"
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/system/specs/contracttest"
	systems "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/kernel/command"
)

// value: a page of releases that answers one release, counts its asks and how many ran at once, and may hold each
// ask until it is let go.
type page struct {
	release engine.Release
	archive []byte
	held    chan struct{}
	unread  bool
	asks    atomic.Int32
	fetches atomic.Int32
	running atomic.Int32
	most    atomic.Int32
}

func (p *page) Latest(ctx context.Context, _ string) (engine.Release, error) {
	p.asks.Add(1)
	now := p.running.Add(1)
	defer p.running.Add(-1)
	for {
		was := p.most.Load()
		if now <= was || p.most.CompareAndSwap(was, now) {
			break
		}
	}
	if p.held != nil {
		select {
		case <-p.held:
		case <-ctx.Done():
			return engine.Release{}, ctx.Err()
		}
	}
	if p.unread {
		return engine.Release{}, errors.New("the page did not answer")
	}
	return p.release, nil
}

func (p *page) Fetch(context.Context, engine.Release, int) ([]byte, error) {
	p.fetches.Add(1)
	return p.archive, nil
}

// value: the engine held open, which keeps the trial it was asked to open on.
type trying struct{ trial *engine.Trial }

func (trying) End(bool)                              {}
func (t trying) Try(trial engine.Trial)              { *t.trial = trial }
func (trying) Held() bool                            { return true }
func (trying) Answers() bool                         { return true }
func (trying) Foreign() string                       { return "" }
func (trying) Stale() string                         { return "" }
func (trying) First(string, []string) (string, bool) { return "", false }

// value: the folder of the apps, whose exchanges past the first `works` fail, as a disk that went away between two.
type stuck struct {
	*systems.Files
	works int
}

func (s *stuck) Exchange(ctx context.Context, one, other string) error {
	if s.works == 0 {
		return errors.New("the disk went away")
	}
	s.works--
	return s.Files.Exchange(ctx, one, other)
}

func holds(t *testing.T, apps *systems.Files, name string) string {
	t.Helper()
	data, _, _, _ := apps.Holds(name + "/" + program)
	return string(data)
}

const program = "Contents/Resources/bin/spwn-next"

// value: a Mac with Spwn 1.0.0 installed in `Applications`, a page that names 1.1.0 with its archive and its sum, and a
// program in its place that answers its hello with the version it says.
func installed(t *testing.T, says string) (*systems.Files, *page, *systems.Runner) {
	t.Helper()
	apps := systems.NewFiles()
	apps.Lay("Spwn Next.app/"+program, []byte("1.0.0"), 0o755)
	archive := contracttest.TarGz(contracttest.Entry{Name: program, Body: "1.1.0", Runs: true})
	sum := sha256.Sum256(archive)
	releases := &page{release: engine.Release{Version: "v1.1.0", Archive: "spwn-next.tar.gz", Sum: hex.EncodeToString(sum[:])}, archive: archive}
	mac := &systems.Runner{Programs: map[string]systems.Program{
		"/Applications/Spwn Next.app/" + program: {Says: says + "\n"},
		systems.Codesign:                         systems.Signed(map[string]string{"/Applications/Spwn Next.app": team, "/Applications/.Spwn Next.app.next": team}),
	}}
	return apps, releases, mac
}

// value: the team that signed the app installed and the one released after it.
const team = "ABCDE12345"

func composedAt(t *testing.T, variables map[string]string, version string, releases engine.Releases, apps system.Files, mac system.Runner, ended *bool) command.Program {
	t.Helper()
	return composedIn(t, ending{ended}, variables, version, releases, apps, mac)
}

func composedIn(t *testing.T, process engine.Process, variables map[string]string, version string, releases engine.Releases, apps system.Files, mac system.Runner) command.Program {
	t.Helper()
	world := engine.World{Project: t.TempDir(), Process: process, Install: engine.Installed{
		Version: version, Releases: releases, At: "/Applications", App: "Spwn Next.app", Program: program,
	}}
	if apps != nil {
		world.Install.Apps = apps
	}
	if mac != nil {
		world.Install.Signatures = doors.Codesign(mac)
	}
	composed, err := engine.Over(fake.Configuration{Variables: variables}, &fake.Clock{}, world, engine.Spaces{Mac: mac})
	if err != nil {
		t.Fatal(err)
	}
	return command.Program{Name: "spwn", Calls: composed.Calls}
}

// invariant: the versions are compared by the precedence of semantic versions: a newer minor that is shorter in
// letters is newer, a release is newer than its own pre-release, and the same version is not newer. Pre-releases are
// compared one dotted part at a time, a part of digits by its number and below a part of letters, and a shorter list
// below a longer one it begins; what follows `+` is no part of the order.
func TestAnUpgradeComparesTheVersionsAsSemanticVersions(t *testing.T) {
	for _, c := range []struct {
		current, latest string
		newer           bool
	}{
		{"0.9.9", "v0.10.0", true},
		{"1.0.0-beta.2", "1.0.0", true},
		{"1.0.0", "v1.0.0", false},
		{"1.2.0", "1.1.9", false},
		{"1.0.0-beta.9", "1.0.0-beta.10", true},
		{"1.0.0-beta.10", "1.0.0-beta.9", false},
		{"1.0.0-beta.2", "1.0.0-beta.11", true},
		{"1.0.0-alpha", "1.0.0-alpha.1", true},
		{"1.0.0-alpha.1", "1.0.0-alpha.beta", true},
		{"1.0.0-1", "1.0.0-alpha", true},
		{"1.0.0-rc.1", "1.0.0-beta.11", false},
		{"1.0.0-beta.1", "1.0.0-beta.1+build.7", false},
		{"1.0.0+build.1", "1.0.0+build.2", false},
	} {
		ended := false
		releases := &page{release: engine.Release{Version: c.latest}}
		told := composedAt(t, nil, c.current, releases, nil, nil, &ended)
		exit, answered, refused := told.Told(context.Background(), []string{"engine", "upgrade", "--check"})
		want := `"newer":false`
		if c.newer {
			want = `"newer":true`
		}
		if exit != 0 || !strings.Contains(answered, want) {
			t.Errorf("%s against %s: exit %d, answered %q, refused %q, want %s", c.current, c.latest, exit, answered, refused, want)
		}
	}
}

// invariant: a build of the sources asks the page of releases nothing, and says why.
func TestABuildOfTheSourcesAsksNothing(t *testing.T) {
	ended := false
	releases := &page{release: engine.Release{Version: "9.9.9"}}
	told := composedAt(t, nil, "dev", releases, nil, nil, &ended)
	exit, _, refused := told.Told(context.Background(), []string{"engine", "upgrade", "--check"})
	if exit == 0 || !strings.Contains(refused, "engine.dev-build") || releases.asks.Load() != 0 {
		t.Errorf("exit %d, refused %q, the page asked %d times", exit, refused, releases.asks.Load())
	}
}

// invariant: asking the page is turned off by one key of the configuration, and then nothing is asked.
func TestAskingIsTurnedOffByAKeyOfTheConfiguration(t *testing.T) {
	ended := false
	releases := &page{release: engine.Release{Version: "9.9.9"}}
	told := composedAt(t, map[string]string{"SPWN_UPGRADE_ASK": "false"}, "1.0.0", releases, nil, nil, &ended)
	exit, _, refused := told.Told(context.Background(), []string{"engine", "upgrade", "--check"})
	if exit == 0 || !strings.Contains(refused, "engine.asking-off") || releases.asks.Load() != 0 {
		t.Errorf("exit %d, refused %q, the page asked %d times", exit, refused, releases.asks.Load())
	}
}

// invariant: two asks of the newest release that race run one at a time: while the first is held, the second waits
// before the page, and asks it once the first has answered.
func TestTwoRacingAsksOfTheNewestReleaseRunOneAtATime(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		ended := false
		releases := &page{release: engine.Release{Version: "1.0.0"}, held: make(chan struct{})}
		told := composedAt(t, nil, "1.0.0", releases, nil, nil, &ended)
		var both sync.WaitGroup
		for range 2 {
			both.Go(func() {
				told.Told(context.Background(), []string{"engine", "upgrade", "--check"})
			})
		}
		synctest.Wait()
		if asked := releases.asks.Load(); asked != 1 {
			t.Errorf("%d asks while the first is held, want 1", asked)
		}
		close(releases.held)
		both.Wait()
		if releases.asks.Load() != 2 || releases.most.Load() != 1 {
			t.Errorf("%d asks, %d at once at most, want 2 asks one at a time", releases.asks.Load(), releases.most.Load())
		}
	})
}

// invariant: a line of releases that is neither stable nor beta is refused before anything is asked, a page that does
// not answer is said so, and a newer version found by a program that runs from no app is never fetched.
func TestAnUpgradeRefusesWhatItCannotDo(t *testing.T) {
	ended := false
	releases := &page{release: engine.Release{Version: "1.1.0"}}
	told := composedAt(t, nil, "1.0.0", releases, nil, nil, &ended)
	if exit, _, refused := told.Told(context.Background(), []string{"engine", "upgrade", "--channel", "nightly"}); exit == 0 || !strings.Contains(refused, "engine.bad-channel") || releases.asks.Load() != 0 {
		t.Errorf("a line of no releases: exit %d, refused %q, %d asks", exit, refused, releases.asks.Load())
	}
	if exit, _, refused := told.Told(context.Background(), []string{"engine", "upgrade"}); exit == 0 || !strings.Contains(refused, "engine.not-installed") {
		t.Errorf("from no app: exit %d, refused %q", exit, refused)
	}
	releases.unread = true
	if exit, _, refused := told.Told(context.Background(), []string{"engine", "upgrade", "--check"}); exit == 0 || !strings.Contains(refused, "engine.releases-unread") {
		t.Errorf("a page that does not answer: exit %d, refused %q", exit, refused)
	}
}

// invariant: an ask cut short by its context is said as cut, never as a page that did not answer.
func TestAnAskCutShortIsNoRefusalOfThePage(t *testing.T) {
	ended := false
	releases := &page{release: engine.Release{Version: "1.1.0"}, held: make(chan struct{})}
	told := composedAt(t, nil, "1.0.0", releases, nil, nil, &ended)
	ctx, cut := context.WithTimeout(context.Background(), 20*time.Millisecond)
	defer cut()
	exit, _, refused := told.Told(ctx, []string{"engine", "upgrade", "--check"})
	if exit == 0 || !strings.Contains(refused, "engine.ask-cut") || strings.Contains(refused, "engine.releases-unread") {
		t.Errorf("exit %d, refused %q, want the ask said as cut", exit, refused)
	}
}

// invariant: a newer version takes the app's place in one exchange and answers its version there; the app before is
// kept beside it while Spwn opens on trial on the new one, and once the new engine answered it is kept as the one
// build before, under `.Spwn Next.app.prev`, as a way back.
func TestAnUpgradeKeepsTheAppBeforeUntilTheNewEngineAnswers(t *testing.T) {
	var trial engine.Trial
	apps, releases, mac := installed(t, "1.1.0")
	told := composedIn(t, trying{&trial}, nil, "1.0.0", releases, apps, mac)
	exit, answered, refused := told.Told(context.Background(), []string{"engine", "upgrade"})
	if exit != 0 || !strings.Contains(answered, `"installed":true`) {
		t.Fatalf("exit %d, answered %q, refused %q", exit, answered, refused)
	}
	if trial.Kept == nil || trial.Back == nil || trial.Version != "1.1.0" {
		t.Fatalf("Spwn was not asked to open on trial on 1.1.0: %+v", trial)
	}
	if now, before := holds(t, apps, "Spwn Next.app"), holds(t, apps, ".Spwn Next.app.next"); now != "1.1.0" || before != "1.0.0" {
		t.Fatalf("on trial, the app in place holds %q and the one beside it %q, want 1.1.0 and 1.0.0", now, before)
	}
	if err := trial.Kept(context.Background()); err != nil {
		t.Fatal(err)
	}
	if names := apps.Names("."); !slices.Equal(names, []string{".Spwn Next.app.prev", "Spwn Next.app"}) || holds(t, apps, "Spwn Next.app") != "1.1.0" || holds(t, apps, ".Spwn Next.app.prev") != "1.0.0" {
		t.Errorf("once kept, the folder of the apps holds %v", names)
	}
}

// value: the page names a newer release, with its archive and its sum, and the program in the app's place answers
// its hello with that version.
func release(releases *page, mac *systems.Runner, version string) {
	releases.archive = contracttest.TarGz(contracttest.Entry{Name: program, Body: version, Runs: true})
	sum := sha256.Sum256(releases.archive)
	releases.release = engine.Release{Version: "v" + version, Archive: "spwn-next.tar.gz", Sum: hex.EncodeToString(sum[:])}
	mac.Programs["/Applications/Spwn Next.app/"+program] = systems.Program{Says: version + "\n"}
}

// value: the released Spwn's app, which lies in the same folder as Spwn Next's and is never this program's.
const spwnApp = "Spwn.app/Contents/MacOS/Spwn"

// invariant: exactly one build before is kept: the next upgrade, once its engine answered, puts the build it replaced
// in its place, and an uninstall takes it away with the app. The released Spwn's app beside them is never touched.
func TestAnUpgradeKeepsOneBuildBeforeAndTheUninstallTakesIt(t *testing.T) {
	var trial engine.Trial
	apps, releases, mac := installed(t, "1.1.0")
	apps.Lay(spwnApp, []byte("the released Spwn"), 0o755)
	for _, step := range []struct{ from, to string }{{"1.0.0", "1.1.0"}, {"1.1.0", "1.2.0"}} {
		release(releases, mac, step.to)
		told := composedIn(t, trying{&trial}, nil, step.from, releases, apps, mac)
		if exit, answered, refused := told.Told(context.Background(), []string{"engine", "upgrade"}); exit != 0 || !strings.Contains(answered, `"installed":true`) {
			t.Fatalf("%s to %s: exit %d, answered %q, refused %q", step.from, step.to, exit, answered, refused)
		}
		if err := trial.Kept(context.Background()); err != nil {
			t.Fatalf("%s to %s: %v", step.from, step.to, err)
		}
		if names := apps.Names("."); !slices.Equal(names, []string{".Spwn Next.app.prev", "Spwn Next.app", "Spwn.app"}) || holds(t, apps, "Spwn Next.app") != step.to || holds(t, apps, ".Spwn Next.app.prev") != step.from {
			t.Errorf("%s to %s: the folder of the apps holds %v, the app %q, the build before %q", step.from, step.to, names, holds(t, apps, "Spwn Next.app"), holds(t, apps, ".Spwn Next.app.prev"))
		}
	}
	_, local := uninstallable(t)
	told := uninstalling(t, closed{}, t.TempDir(), apps, local, nil)
	if exit, answered, refused := told.Told(context.Background(), []string{"engine", "uninstall", "--confirm", "uninstall"}); exit != 0 || !strings.Contains(answered, `"/Applications/.Spwn Next.app.prev"`) {
		t.Fatalf("uninstall: exit %d, answered %q, refused %q", exit, answered, refused)
	}
	if names := apps.Names("."); !slices.Equal(names, []string{"Spwn.app"}) {
		t.Errorf("uninstalled, the folder of the apps holds %v", names)
	}
	if data, mode, _, _ := apps.Holds(spwnApp); string(data) != "the released Spwn" || mode != 0o755 {
		t.Errorf("the released Spwn's app holds %q, mode %o", data, mode)
	}
}

// invariant: a new engine that never answers its first hello is rolled back: the app before is in its place again,
// and nothing else is left.
func TestANewEngineThatNeverAnswersIsRolledBack(t *testing.T) {
	var trial engine.Trial
	apps, releases, mac := installed(t, "1.1.0")
	told := composedIn(t, trying{&trial}, nil, "1.0.0", releases, apps, mac)
	if exit, _, refused := told.Told(context.Background(), []string{"engine", "upgrade"}); exit != 0 || trial.Back == nil {
		t.Fatalf("exit %d, refused %q, no trial asked", exit, refused)
	}
	if err := trial.Back(context.Background()); err != nil {
		t.Fatal(err)
	}
	if names := apps.Names("."); !slices.Equal(names, []string{"Spwn Next.app"}) || holds(t, apps, "Spwn Next.app") != "1.0.0" {
		t.Errorf("rolled back, the folder of the apps holds %v, the app %q", names, holds(t, apps, "Spwn Next.app"))
	}
}

// invariant: a rollback whose exchange back fails is said as failed, never as rolled back, with the name the app before
// lies under; both apps stay, and the next upgrade is refused before anything is fetched. The same holds for a trial
// whose exchange back fails.
func TestAFailedRollbackIsSaidAndRefusesTheNextUpgrade(t *testing.T) {
	ended := false
	apps, releases, mac := installed(t, "1.0.0")
	told := composedAt(t, nil, "1.0.0", releases, &stuck{Files: apps, works: 1}, mac, &ended)
	exit, _, refused := told.Told(context.Background(), []string{"engine", "upgrade"})
	if exit == 0 || !strings.Contains(refused, "engine.rollback-failed: /Applications/.Spwn Next.app.next") || strings.Contains(refused, "engine.rolled-back") {
		t.Fatalf("exit %d, refused %q, want the rollback said as failed", exit, refused)
	}
	if now, before := holds(t, apps, "Spwn Next.app"), holds(t, apps, ".Spwn Next.app.next"); now != "1.1.0" || before != "1.0.0" {
		t.Fatalf("the app in place holds %q and the one beside it %q", now, before)
	}
	fetched := releases.fetches.Load()
	exit, _, refused = told.Told(context.Background(), []string{"engine", "upgrade"})
	if exit == 0 || !strings.Contains(refused, "engine.unfinished: /Applications/.Spwn Next.app.next") || releases.fetches.Load() != fetched {
		t.Errorf("upgrade again: exit %d, refused %q, %d fetches after %d", exit, refused, releases.fetches.Load(), fetched)
	}
	if now, before := holds(t, apps, "Spwn Next.app"), holds(t, apps, ".Spwn Next.app.next"); now != "1.1.0" || before != "1.0.0" {
		t.Errorf("upgrade again moved the apps: %q in place, %q beside it", now, before)
	}

	var trial engine.Trial
	apps, releases, mac = installed(t, "1.1.0")
	told = composedIn(t, trying{&trial}, nil, "1.0.0", releases, &stuck{Files: apps, works: 1}, mac)
	if exit, _, refused := told.Told(context.Background(), []string{"engine", "upgrade"}); exit != 0 || trial.Back == nil {
		t.Fatalf("exit %d, refused %q, no trial asked", exit, refused)
	}
	if err := trial.Back(context.Background()); err == nil || !strings.Contains(err.Error(), "engine.rollback-failed") {
		t.Errorf("a trial whose exchange back fails answered %v", err)
	}
}

// invariant: a new version that does not answer its hello in its place is exchanged back: the app before is in its
// place again, nothing else is left, and Spwn keeps running on it.
func TestAnUpgradeThatFailsItsHelloRollsBack(t *testing.T) {
	ended := false
	apps, releases, mac := installed(t, "1.0.0")
	told := composedAt(t, nil, "1.0.0", releases, apps, mac, &ended)
	exit, _, refused := told.Told(context.Background(), []string{"engine", "upgrade"})
	if exit == 0 || !strings.Contains(refused, "engine.rolled-back") {
		t.Errorf("exit %d, refused %q", exit, refused)
	}
	if data, _, _, _ := apps.Holds("Spwn Next.app/" + program); string(data) != "1.0.0" {
		t.Errorf("the app in place holds %q", data)
	}
	if names := apps.Names("."); !slices.Equal(names, []string{"Spwn Next.app"}) {
		t.Errorf("the folder of the apps holds %v", names)
	}
	if ended {
		t.Error("Spwn was asked to open again on a version that rolled back")
	}
}

// invariant: an archive whose sum is not the one its page names lands nowhere.
func TestAnArchiveOfAnotherSumIsNeverInstalled(t *testing.T) {
	ended := false
	apps, releases, mac := installed(t, "1.1.0")
	releases.release.Sum = strings.Repeat("0", 64)
	told := composedAt(t, nil, "1.0.0", releases, apps, mac, &ended)
	exit, _, refused := told.Told(context.Background(), []string{"engine", "upgrade"})
	if exit == 0 || !strings.Contains(refused, "engine.unverified") {
		t.Errorf("exit %d, refused %q", exit, refused)
	}
	if names := apps.Names("."); !slices.Equal(names, []string{"Spwn Next.app"}) {
		t.Errorf("the folder of the apps holds %v", names)
	}
	if len(mac.Asked()) != 0 || ended {
		t.Errorf("a program was run %d times, or Spwn opened again", len(mac.Asked()))
	}
}

// invariant: an app whose signature does not hold, or that another team signed, never takes the place of the app
// that runs, and neither does any app while the one that runs names no team: what was unpacked is discarded, the
// new program is never run, and Spwn is not asked to open again.
func TestAnAppNotSignedByTheTeamOfThisOneIsNeverInstalled(t *testing.T) {
	for _, c := range []struct {
		does  string
		teams map[string]string
	}{
		{"signed by another team", map[string]string{"/Applications/Spwn Next.app": team, "/Applications/.Spwn Next.app.next": "ZZZZZ99999"}},
		{"not signed", map[string]string{"/Applications/Spwn Next.app": team}},
		{"signed with no team", map[string]string{"/Applications/Spwn Next.app": team, "/Applications/.Spwn Next.app.next": ""}},
		{"beside an app that runs with no team", map[string]string{"/Applications/Spwn Next.app": "", "/Applications/.Spwn Next.app.next": ""}},
	} {
		ended := false
		apps, releases, mac := installed(t, "1.1.0")
		mac.Programs[systems.Codesign] = systems.Signed(c.teams)
		told := composedAt(t, nil, "1.0.0", releases, apps, mac, &ended)
		exit, _, refused := told.Told(context.Background(), []string{"engine", "upgrade"})
		if exit == 0 || !strings.Contains(refused, "engine.unsigned") {
			t.Errorf("%s: exit %d, refused %q", c.does, exit, refused)
		}
		if names := apps.Names("."); !slices.Equal(names, []string{"Spwn Next.app"}) || holds(t, apps, "Spwn Next.app") != "1.0.0" {
			t.Errorf("%s: the folder of the apps holds %v", c.does, names)
		}
		for _, ran := range mac.Asked() {
			if ran.Program != systems.Codesign {
				t.Errorf("%s: %s was run", c.does, ran.Program)
			}
		}
		if ended {
			t.Errorf("%s: Spwn was asked to open again", c.does)
		}
	}
}
