package specs_test

import (
	"bytes"
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"spwn.sh/core/kernel/command"
	"spwn.sh/core/machine/machine"
)

// value: the paired Macs of the proofs as a link would report them: `mini`, whose address and hardware address it
// knows, `far`, which it knows nothing of, and `odd`, whose address ssh would read as an option; any other name is
// paired to no Mac. What each wake sent, and each notice told.
type pairing struct {
	mu     sync.Mutex
	sent   [][]byte
	told   []string
	fails  error
	sendTo error
	answer chan struct{}
}

func (p *pairing) macs() machine.Macs {
	known := map[string]machine.Paired{
		"mini": {Address: "192.168.1.20", Hardware: "a4:83:e7:01:02:03"},
		"far":  {},
		"odd":  {Address: "-oProxyCommand=touch /tmp/pwned", Hardware: "a4:83:e7"},
	}
	return machine.Macs{
		Mac: func(_ context.Context, name string) (machine.Paired, bool, error) {
			mac, found := known[name]
			return mac, found, p.fails
		},
		Send: func(_ context.Context, packet []byte) error {
			p.mu.Lock()
			defer p.mu.Unlock()
			p.sent = append(p.sent, packet)
			return p.sendTo
		},
		Answers: func(context.Context, string) bool {
			select {
			case <-p.answer:
				return true
			default:
				return false
			}
		},
		Tell: func(title, body string) {
			p.mu.Lock()
			defer p.mu.Unlock()
			p.told = append(p.told, title+": "+body)
		},
		Known:  "/state/ssh",
		Every:  time.Millisecond,
		Within: time.Minute,
	}
}

// invariant: every declared outcome of `machines.unlock` and `machines.wake`, once, through the command derived from
// their declarations. A wake sends the one Wake-on-LAN packet of the Mac's hardware address; an unlock answers its
// address and a known hosts file of its own, and refuses an address ssh would read as an option.
func TestEveryDeclaredOutcomeOfUnlockAndWake(t *testing.T) {
	p := &pairing{answer: make(chan struct{})}
	failing := &pairing{fails: errors.New("the book is unreadable")}
	refusing := &pairing{sendTo: errors.New("no route to the local network")}
	calls := machine.MacCalls(p.macs())
	outcomes := []outcome{
		{"machines.unlock", "done", calls, []string{"machines", "unlock", "mini"}, 0, `{"mac":"mini","address":"192.168.1.20","known":"/state/ssh/mini.preboot"}` + "\n", ""},
		{"machines.unlock", "machine.no-mac", calls, []string{"machines", "unlock", "ghost"}, 2, "", "machine.no-mac: ghost"},
		{"machines.unlock", "machine.unaddressed", calls, []string{"machines", "unlock", "far"}, 2, "", "machine.unaddressed: far"},
		{"machines.unlock", "machine.unaddressed, an option", calls, []string{"machines", "unlock", "odd"}, 2, "", "machine.unaddressed: odd"},
		{"machines.unlock", "machine.host-failed", machine.MacCalls(failing.macs()), []string{"machines", "unlock", "mini"}, 1, "", "machine.host-failed: mini: the book is unreadable"},
		{"machines.wake", "done", calls, []string{"machines", "wake", "mini"}, 0, `{"mac":"mini","sent":true,"told":false}` + "\n", ""},
		{"machines.wake", "machine.bad-wake", calls, []string{"machines", "wake", "mini", "--no-packet"}, 2, "", "machine.bad-wake: mini"},
		{"machines.wake", "machine.no-mac", calls, []string{"machines", "wake", "ghost"}, 2, "", "machine.no-mac: ghost"},
		{"machines.wake", "machine.unaddressed", calls, []string{"machines", "wake", "far"}, 2, "", "machine.unaddressed: far"},
		{"machines.wake", "machine.unaddressed, half an address", calls, []string{"machines", "wake", "odd"}, 2, "", "machine.unaddressed: odd"},
		{"machines.wake", "machine.host-failed", machine.MacCalls(refusing.macs()), []string{"machines", "wake", "mini"}, 1, "", "machine.host-failed: mini: no route to the local network"},
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		exit, answered, refused := command.Program{Name: "spwn", Calls: o.calls}.Told(context.Background(), o.args)
		if exit != o.exit || answered != o.answered || refused != o.refused {
			t.Errorf("%s, %s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", o.call, o.outcome, exit, o.exit, answered, o.answered, refused, o.refused)
		}
		proven[o.call+" "+o.outcome] = true
	}
	for _, handler := range calls {
		meta := handler.Meta()
		if !proven[meta.Name+" done"] {
			t.Errorf("%s has no specification of its success", meta.Name)
		}
		for _, mode := range meta.Errors {
			if !proven[meta.Name+" "+string(mode.Code)] {
				t.Errorf("%s declares %s and no specification proves it", meta.Name, mode.Code)
			}
		}
	}
	mini := []byte{0xa4, 0x83, 0xe7, 0x01, 0x02, 0x03}
	want := append(bytes.Repeat([]byte{0xFF}, 6), bytes.Repeat(mini, 16)...)
	if len(p.sent) != 1 || !bytes.Equal(p.sent[0], want) {
		t.Errorf("the wakes sent %x; want the one packet %x", p.sent, want)
	}
}

// invariant: a told wake tells the owner once, the moment the Mac's engine answers again, and not before; with
// --no-packet it sends nothing.
func TestAToldWakeTellsOnceTheMacAnswersAgain(t *testing.T) {
	p := &pairing{answer: make(chan struct{})}
	exit, answered, refused := command.Program{Name: "spwn", Calls: machine.MacCalls(p.macs())}.Told(context.Background(), []string{"machines", "wake", "mini", "--tell", "--no-packet"})
	if exit != 0 || answered != `{"mac":"mini","sent":false,"told":true}`+"\n" || refused != "" {
		t.Fatalf("exit %d, answered %q, refused %q", exit, answered, refused)
	}
	time.Sleep(20 * time.Millisecond)
	p.mu.Lock()
	early := len(p.told)
	p.mu.Unlock()
	close(p.answer)
	deadline := time.Now().Add(5 * time.Second)
	for {
		p.mu.Lock()
		told, sent := append([]string(nil), p.told...), len(p.sent)
		p.mu.Unlock()
		if len(told) > 0 || time.Now().After(deadline) {
			if early != 0 || len(told) != 1 || told[0] != "A Mac answers again: mini answers again" || sent != 0 {
				t.Errorf("told %d before it answered and %q after, %d packets sent; want one notice after, nothing sent", early, told, sent)
			}
			return
		}
		time.Sleep(time.Millisecond)
	}
}
