package fake

import (
	"errors"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/machines"
	"github.com/jterrazz/studio-station/apps/engine/machines/contract/contracttest"
	"github.com/jterrazz/studio-station/apps/engine/world"
)

func TestTheFakeChecksKeepTheCheckRunnerContract(t *testing.T) {
	contracttest.CheckRunner(t, func(*testing.T) contracttest.CheckRunnerSubject {
		w := &world.World{ThisMac: "mac-mini"}
		w.Mac("mac-mini").VMs = map[string]*world.VM{"infra": {PID: 2001}}
		return contracttest.CheckRunnerSubject{
			Runner:    CheckRunnerOf(w, "mac-mini"),
			Answering: func() machines.CheckTarget { return machines.CheckTarget{Dial: "192.168.64.5:6443", Name: "infra"} },
			Refusing: func() machines.CheckTarget {
				w.Script = append(w.Script, world.Fault{Call: "CheckRunner.Run"})
				return machines.CheckTarget{Dial: "192.168.64.5:6443", Name: "infra"}
			},
		}
	})
}

func TestAFakeCheckReadsItsOwnMacsVMOfANameAnotherMacHoldsToo(t *testing.T) {
	w := &world.World{ThisMac: "mac-mini"}
	w.Mac("air").VMs = map[string]*world.VM{"infra": {PID: 1001}}
	w.Mac("mac-mini").VMs = map[string]*world.VM{"infra": {}}
	target := machines.CheckTarget{Dial: "192.168.64.5:6443", Name: "infra"}
	if _, err := CheckRunnerOf(w, "mac-mini").Run(t.Context(), target); !errors.Is(err, ErrNoAnswer) {
		t.Errorf("a check from mac-mini of its stopped infra answered %v, want no answer, never air's running infra", err)
	}
	if _, err := CheckRunnerOf(w, "air").Run(t.Context(), target); err != nil {
		t.Errorf("a check from air of its running infra answered %v, want an answer", err)
	}
}
