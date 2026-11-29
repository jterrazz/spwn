package process

import (
	"errors"
	"testing"

	model "github.com/jterrazz/studio-station/apps/engine/machines"
)

func TestABridgedVMWhoseLockCannotBeReadIsNotRun(t *testing.T) {
	h := newHarness(t, model.VMRecord{Name: "t", Lifetime: model.Persistent, Network: model.Bridged})
	h.m.mu.Lock()
	h.m.lockErr = errors.New("its image is not read")
	h.m.mu.Unlock()
	v, _ := h.d.find("t")
	if err := h.d.start(cancelled(t), v); err == nil {
		t.Error("the start of a bridged VM whose lock cannot be read answered no error, want a refusal")
	}
	if h.runs() != 0 {
		t.Errorf("a bridged VM whose lock cannot be read was run %d times, want none", h.runs())
	}
}

func TestAVMBehindItsMacWhoseLockCannotBeReadIsStillRun(t *testing.T) {
	h := newHarness(t, model.VMRecord{Name: "t", Lifetime: model.Persistent})
	h.m.mu.Lock()
	h.m.lockErr = errors.New("its image is not read")
	h.m.mu.Unlock()
	v, _ := h.d.find("t")
	if err := h.d.start(cancelled(t), v); err != nil {
		t.Errorf("the start of a VM behind its Mac whose lock cannot be read: %v, want a run", err)
	}
	if h.runs() != 1 {
		t.Errorf("a VM behind its Mac whose lock cannot be read was run %d times, want 1", h.runs())
	}
}
