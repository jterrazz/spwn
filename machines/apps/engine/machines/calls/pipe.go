package calls

import (
	"context"
	"strconv"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/core/call"

	model "github.com/jterrazz/studio-station/apps/engine/machines"
	"github.com/jterrazz/studio-station/apps/engine/machines/contract"
)

const pipeIPWait = 5 * time.Second

func (s *Machinist) CheckPipe(ctx context.Context, name string) (model.VMRecord, error) {
	if err := s.CheckMac(); err != nil {
		return model.VMRecord{}, err
	}
	t, err := s.Resolve(ctx, name)
	if err != nil {
		return model.VMRecord{}, err
	}
	if t.Row() == call.FarVM {
		return model.VMRecord{}, &model.NotThisMacError{Name: t.VM(), Mac: t.Computer()}
	}
	return s.VM(t.Name(), "pipe")
}

func (s *Machinist) Pipe(ctx context.Context, name string, pipe func(ctx context.Context, ip string, port int) error) error {
	// invariant: the VM's NAT ip is read at each pipe, never written into a block:
	// the hypervisor's DHCP lease may change across runs; the pipe needs no daemon.
	rec, err := s.CheckPipe(ctx, name)
	if err != nil {
		return err
	}
	name = rec.Name
	state, err := s.hypervisorState(ctx, name)
	if err != nil {
		return err
	}
	if state != contract.DiskRunning {
		return &model.StoppedError{Name: name, Lifetime: rec.Lifetime}
	}
	addr, err := s.engine.Address(ctx, name, pipeIPWait)
	if err != nil {
		return &model.SSHDClosedError{Name: name, Addr: name, Cause: err}
	}
	ip := addr.String()
	port := s.o.GuestPort
	if port == 0 {
		port = 22
	}
	if err := pipe(ctx, ip, port); err != nil {
		return &model.SSHDClosedError{Name: name, Addr: ip + ":" + strconv.Itoa(port), Cause: err}
	}
	return nil
}
