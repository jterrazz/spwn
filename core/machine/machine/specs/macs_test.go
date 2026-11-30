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
// paired to no Mac. What each wake sent; what the Mac's engine answers at each look, in order, then nothing more to
// look at; how many times it was asked and looked again; and each notice told.
type pairing struct {
	mu      sync.Mutex
	sent    [][]byte
	answers []bool
	asked   int
	looked  int
	told    chan string
	fails   error
	sendTo  error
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
			p.mu.Lock()
			defer p.mu.Unlock()
			p.asked++
			return p.asked <= len(p.answers) && p.answers[p.asked-1]
		},
		Look: func(context.Context) bool {
			p.mu.Lock()
			defer p.mu.Unlock()
			p.looked++
			return p.looked < len(p.answers)
		},
		Tell: func(title, body string) {
			p.told <- title + ": " + body
		},
		Known:  "/state/ssh",
		Within: time.Hour,
	}
}

// value: what the fake was asked and sent, read under its lock.
func (p *pairing) counts() (asked, looked, sent int) {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.asked, p.looked, len(p.sent)
}

// invariant: every declared outcome of `machines.unlock` and `machines.wake`, once, through the command derived from
// their declarations. A wake sends the one Wake-on-LAN packet of the Mac's hardware address; an unlock answers its
// address and a known hosts file of its own, and refuses an address ssh would read as an option.
func TestEveryDeclaredOutcomeOfUnlockAndWake(t *testing.T) {
	p := &pairing{}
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
	p.mu.Lock()
	defer p.mu.Unlock()
	if len(p.sent) != 1 || !bytes.Equal(p.sent[0], want) {
		t.Errorf("the wakes sent %x; want the one packet %x", p.sent, want)
	}
}

// invariant: a told wake tells the owner once, the moment the Mac's engine answers again, and not before; with
// --no-packet it sends nothing.
func TestAToldWakeTellsOnceTheMacAnswersAgain(t *testing.T) {
	p := &pairing{answers: []bool{false, false, true}, told: make(chan string, 2)}
	exit, answered, refused := command.Program{Name: "spwn", Calls: machine.MacCalls(p.macs())}.Told(context.Background(), []string{"machines", "wake", "mini", "--tell", "--no-packet"})
	if exit != 0 || answered != `{"mac":"mini","sent":false,"told":true}`+"\n" || refused != "" {
		t.Fatalf("exit %d, answered %q, refused %q", exit, answered, refused)
	}
	told := <-p.told
	asked, looked, sent := p.counts()
	if told != "A Mac answers again: mini answers again" || asked != 3 || looked != 2 || sent != 0 || len(p.told) != 0 {
		t.Errorf("told %q after asking %d times and looking again %d, %d packets sent, %d more notices; want one notice at the third answer, after two looks, nothing sent", told, asked, looked, sent, len(p.told))
	}
}

// invariant: a told wake whose Mac never answers while it looks tells nothing.
func TestAToldWakeOfAMacThatNeverAnswersTellsNothing(t *testing.T) {
	p := &pairing{answers: []bool{false, false}, told: make(chan string, 1)}
	done := make(chan struct{})
	macs := p.macs()
	look := macs.Look
	macs.Look = func(ctx context.Context) bool {
		again := look(ctx)
		if !again {
			close(done)
		}
		return again
	}
	exit, _, _ := command.Program{Name: "spwn", Calls: machine.MacCalls(macs)}.Told(context.Background(), []string{"machines", "wake", "mini", "--tell"})
	<-done
	if asked, looked, sent := p.counts(); exit != 0 || len(p.told) != 0 || asked != 2 || looked != 2 || sent != 1 {
		t.Errorf("exit %d, %d notices, asked %d, looked %d, sent %d; want no notice after two answers and the packet sent", exit, len(p.told), asked, looked, sent)
	}
}
