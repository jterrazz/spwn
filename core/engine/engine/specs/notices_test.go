package specs_test

import (
	"context"
	"strings"
	"sync"
	"testing"
	"time"

	"spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/engine/host"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/failure"
)

// value: a check of the proofs whose words the proof sets, which says each time it was read.
type sayer struct {
	mutex sync.Mutex
	says  []string
	reads int
	read  chan struct{}
}

func (s *sayer) counted() int {
	s.mutex.Lock()
	defer s.mutex.Unlock()
	return s.reads
}

func (s *sayer) set(says ...string) {
	s.mutex.Lock()
	defer s.mutex.Unlock()
	s.says = says
}

func (s *sayer) found() []extension.Finding {
	s.mutex.Lock()
	defer s.mutex.Unlock()
	s.reads++
	found := make([]extension.Finding, len(s.says))
	for i, says := range s.says {
		found[i] = extension.Finding{Says: says, Repair: "set it right by hand"}
	}
	return found
}

var probed = extension.Declaration[struct{}, struct{}]{Name: "noticer.probe", Summary: "Answer nothing.", Example: "noticer probe"}

func noticer(s *sayer) extension.Extension {
	return extension.Extension{
		Name:    "noticer",
		Summary: "A part of the proofs whose check says what the proof sets.",
		Space:   extension.MachineSpace,
		Calls: []extension.Call{extension.Bind(probed, func(context.Context, extension.Machine, struct{}) (struct{}, error) {
			return struct{}{}, nil
		})},
		Commands: []extension.Command{{Call: probed.Name, On: extension.OnMachine, Refuses: []string{}}},
		Checks: []extension.Check{{Name: "disk", Read: func(context.Context, extension.Machine) ([]extension.Finding, error) {
			found := s.found()
			select {
			case s.read <- struct{}{}:
			default:
			}
			return found, nil
		}}},
	}
}

// value: the engine with the noticer on This Mac alone, and a watch of its notices, open until the proof ends, whose
// first reading of the needs is done.
func watched(t *testing.T, s *sayer) (engine.Core, <-chan contract.Notice) {
	t.Helper()
	core := noticed(t, s)
	told := watch(t, core)
	<-s.read
	return core, told
}

// value: the engine with the noticer on This Mac alone.
func noticed(t *testing.T, s *sayer) engine.Core {
	t.Helper()
	spaces := engine.Spaces{Fleet: func(engine.Reach) engine.Fleet {
		return engine.Fleet{
			Names: func(context.Context) ([]string, error) { return []string{extension.ThisMac}, nil },
			Find: func(_ context.Context, name string) error {
				if name != extension.ThisMac {
					return host.NoMachine.Of(name)
				}
				return nil
			},
		}
	}}
	core, err := engine.Over(fake.Configuration{}, &fake.Clock{}, engine.World{Project: t.TempDir()}, spaces, noticer(s))
	if err != nil {
		t.Fatal(err)
	}
	return core
}

// value: a watch of the engine's notices, open until the proof ends.
func watch(t *testing.T, core engine.Core) <-chan contract.Notice {
	t.Helper()
	told := make(chan contract.Notice, 32)
	ctx, stop := context.WithCancel(context.Background())
	ended := make(chan error, 1)
	for _, handler := range core.Calls {
		if handler.Meta().Name != contract.NoticesOf.Name {
			continue
		}
		go func() {
			_, err := handler.Invoke(ctx, nil, func(document any) { told <- document.(contract.Notice) })
			ended <- err
		}()
	}
	t.Cleanup(func() {
		stop()
		if err := <-ended; err != nil {
			t.Errorf("the watch ended on %v, want nothing", err)
		}
	})
	return told
}

// invariant: an act that ran long is told as it ends, in the words of its call and how it ended; one that ran shorter
// is not told, so the first notice after it is the long one's.
func TestALongActIsToldAsItEndsAndAShortOneIsNot(t *testing.T) {
	core, told := watched(t, &sayer{read: make(chan struct{}, 1)})
	refused := failure.Mode{Code: "machines.held", Type: failure.Refused, When: "it is held", Repair: "let it go"}
	broke := failure.Mode{Code: "machines.unreachable", Type: failure.Failed, When: "it is gone", Repair: "start it"}
	cases := []struct {
		took time.Duration
		err  error
		want string
	}{
		{4 * time.Minute, nil, "machines.create is done, after 4 min"},
		{45 * time.Second, broke.Of("dev"), "machines.create failed: machines.unreachable, after 45 s"},
		{30 * time.Second, refused.Of("dev"), "machines.create was refused: machines.held, after 30 s"},
	}
	for _, c := range cases {
		core.Ended("machines.create", 29*time.Second, nil)
		core.Ended("machines.create", c.took, c.err)
		if notice := <-told; notice != (contract.Notice{Kind: contract.ActEnded, Title: "A long act ended", Body: c.want}) {
			t.Errorf("after %s told %+v, want the body %q", c.took, notice, c.want)
		}
	}
}

// invariant: a need is told at the first reading that lists it, once; the needs listed as the watch opened are not
// told, and a need that left and came back is told again.
func TestANeedIsToldOnceAsItAppears(t *testing.T) {
	s := &sayer{read: make(chan struct{}, 1)}
	s.set("the disk is full")
	core, told := watched(t, s)
	read := func() {
		core.Ended("machines.start", time.Second, nil)
		<-s.read
	}
	read()
	s.set("the disk is full", "the clock drifts")
	read()
	if notice := <-told; notice != (contract.Notice{Kind: contract.NewNeed, Title: "Spwn needs you", Body: "This Mac: the clock drifts"}) {
		t.Fatalf("told %+v, want the clock that drifts alone", notice)
	}
	read()
	s.set("the clock drifts")
	read()
	s.set("the clock drifts", "the disk is full")
	read()
	if notice := <-told; notice.Body != "This Mac: the disk is full" {
		t.Fatalf("told %+v, want the full disk, back, and nothing between", notice)
	}
}

// invariant: the needs are read once for every watch: two windows that watch cost one reading after an act ended, and
// each is told the new need of that reading.
func TestTwoWatchesShareOneReadingOfTheNeeds(t *testing.T) {
	s := &sayer{read: make(chan struct{}, 1)}
	core := noticed(t, s)
	first, second := watch(t, core), watch(t, core)
	for deadline := time.Now().Add(5 * time.Second); s.counted() < 2; time.Sleep(5 * time.Millisecond) {
		if time.Now().After(deadline) {
			t.Fatalf("the needs were read %d times as two watches opened, want 2", s.counted())
		}
	}
	s.set("the clock drifts")
	core.Ended("machines.start", time.Second, nil)
	for _, told := range []<-chan contract.Notice{first, second} {
		if notice := <-told; notice.Body != "This Mac: the clock drifts" {
			t.Fatalf("told %+v, want the clock that drifts", notice)
		}
	}
	if reads := s.counted(); reads != 3 {
		t.Errorf("the needs were read %d times, want 3: one as each watch opened, then one for both", reads)
	}
}

// invariant: a need's words pass the screen of secrets before a notice carries them, and are cut short, on a whole
// character, before a notification holds them.
func TestANoticeOfANeedIsScreenedAndCut(t *testing.T) {
	s := &sayer{read: make(chan struct{}, 1)}
	core, told := watched(t, s)
	s.set("the hook answered 401 to Authorization: Bearer vq7correcthorsebattery")
	core.Ended("machines.start", time.Second, nil)
	if notice := <-told; strings.Contains(notice.Body, "vq7correcthorsebattery") {
		t.Errorf("told %+v, which holds the token", notice)
	}
	s.set("the hook answered 401 to Authorization: Bearer vq7correcthorsebattery", strings.Repeat("é", 400))
	core.Ended("machines.start", time.Second, nil)
	if notice := <-told; notice.Body != "This Mac: "+strings.Repeat("é", 115)+"…" {
		t.Errorf("told a body of %d bytes, want 240 bytes of whole characters and the mark of its cut", len(notice.Body))
	}
}
