package application

import (
	"context"
	"path"
	"time"

	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/domain"
)

// value: the paired Macs as the link reaches them: the Mac paired under a name, found false for a name the book does
// not hold; the packet of a wake sent on the local network, none sending nothing; whether the Mac's engine answers
// now; who tells the owner; the folder of the pre-boot known hosts; and how often and how long a told wake looks.
type Macs struct {
	Mac     func(ctx context.Context, name string) (domain.Paired, bool, error)
	Send    func(ctx context.Context, packet []byte) error
	Answers func(ctx context.Context, name string) bool
	Tell    func(title, body string)
	Known   string
	Every   time.Duration
	Within  time.Duration
}

func (m Macs) paired(ctx context.Context, name string) (domain.Paired, error) {
	mac, found, err := m.Mac(ctx, name)
	switch {
	case err != nil:
		return domain.Paired{}, contract.HostFailed.Because(name, err)
	case !found:
		return domain.Paired{}, contract.NoMac.Of(name)
	}
	return mac, nil
}

// invariant: an unlock answers where the owner's own ssh reaches the Mac's pre-boot sshd, which asks the disk's
// password: its address on the local network, read by ssh as a host alone, and a file of known hosts of its own,
// since that sshd holds another host key than the Mac it unlocks. A Mac the book does not hold, or one whose address
// the link does not know, is refused before anything is dialed.
func (m Macs) Unlock(ctx context.Context, in contract.MacInput) (contract.Unlocking, error) {
	mac, err := m.paired(ctx, in.Mac)
	if err != nil {
		return contract.Unlocking{}, err
	}
	if !domain.Addressed(mac.Address) {
		return contract.Unlocking{}, contract.Unaddressed.Of(in.Mac)
	}
	return contract.Unlocking{Mac: in.Mac, Address: mac.Address, Known: path.Join(m.Known, in.Mac+".preboot")}, nil
}

// invariant: a wake sends one Wake-on-LAN packet to the Mac's hardware address, unless --no-packet, which is refused
// without --tell since it would do nothing. With --tell, the owner is told once, by a notice, the moment the Mac's
// engine answers again, looked at every `Every` for `Within` after the wake answered; a Mac that never answers in that
// time is told nothing.
func (m Macs) Wake(ctx context.Context, in contract.WakeInput) (contract.Woken, error) {
	tell, send := in.Tell == "true", in.NoPacket != "true"
	if !send && !tell {
		return contract.Woken{}, contract.BadWake.Of(in.Mac)
	}
	mac, err := m.paired(ctx, in.Mac)
	if err != nil {
		return contract.Woken{}, err
	}
	if send {
		packet, err := domain.Packet(mac.Hardware)
		if err != nil || m.Send == nil {
			return contract.Woken{}, contract.Unaddressed.Of(in.Mac)
		}
		if err := m.Send(ctx, packet); err != nil {
			return contract.Woken{}, contract.HostFailed.Because(in.Mac, err)
		}
	}
	if tell {
		go m.watch(context.WithoutCancel(ctx), in.Mac)
	}
	return contract.Woken{Mac: in.Mac, Sent: send, Told: tell}, nil
}

func (m Macs) watch(ctx context.Context, name string) {
	ctx, stop := context.WithTimeout(ctx, m.Within)
	defer stop()
	ticker := time.NewTicker(m.Every)
	defer ticker.Stop()
	for {
		if m.Answers(ctx, name) {
			m.Tell("A Mac answers again", name+" answers again")
			return
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}
