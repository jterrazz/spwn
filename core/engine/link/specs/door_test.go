package specs

import (
	"context"
	"strings"
	"testing"

	devices "spwn.sh/core/engine/device/contract"
	"spwn.sh/core/engine/link/specs/linktest"
)

// invariant: two paired Macs open the link over ssh, each proving its device key: the dialer reaches the far Mac by
// the name its book gave it, and the far Mac reads the dialer by the name its own book gave, from the key ssh proved.
func TestTwoPairedMacsOpenTheLinkOverTheirKeys(t *testing.T) {
	a, b := pairedBuilds(t)
	ab, err := a.Reach(t, b, b.Name)
	if err != nil {
		t.Fatalf("a reaches b: %v", err)
	}
	if out, err := ask(a, ab, "whoami.read"); err != nil || string(out) != `{"device":"studio"}` {
		t.Errorf("b reads a over ssh as %s, %v", out, err)
	}
	if out, err := ask(a, ab, "notes.read"); err != nil || string(out) != `{"text":"milk"}` {
		t.Errorf("a far call over ssh: %s, %v", out, err)
	}
	ba, err := b.Reach(t, a, a.Name)
	if err != nil {
		t.Fatalf("b reaches a: %v", err)
	}
	if out, err := ask(b, ba, "whoami.read"); err != nil || string(out) != `{"device":"mini"}` {
		t.Errorf("a reads b over ssh as %s, %v", out, err)
	}
}

// invariant: a key the door's book never paired is refused by ssh itself, before the link reads a byte of it, and
// no handler of the door runs.
func TestAKeyTheDoorNeverPairedIsRefusedBeforeTheLink(t *testing.T) {
	_, b := pairedBuilds(t)
	stranger := linktest.New(t, "stranger", "0.42.0")
	stranger.Pair(t, b, "")
	if peer, err := stranger.Reach(t, b, b.Name); peer != nil || !refusedByTheDoor(err) {
		t.Errorf("a key b never paired opened the link: %v", err)
	}
	if ran := b.Ran.Names(); len(ran) != 0 {
		t.Errorf("handlers ran for a stranger: %v", ran)
	}
}

// invariant: a Mac is dialed by the name its book gave it, and only the key paired under that name may answer: a
// door that answers with any other key, even one this Mac trusts, is refused before this Mac's key signs, and a name
// the book does not hold dials nothing.
func TestADialIsAnsweredByTheKeyPairedUnderItsName(t *testing.T) {
	a, b := pairedBuilds(t)
	c := linktest.New(t, "laptop", "0.42.0")
	a.Pair(t, c, "")
	c.Pair(t, a, "")
	if peer, err := a.Reach(t, c, b.Name); err == nil || peer != nil || !strings.Contains(err.Error(), "another key") {
		t.Errorf("laptop's door answered for mini: %v", err)
	}
	if peer, err := a.Reach(t, b, "nobody"); code(err) != devices.Unknown.Code || peer != nil {
		t.Errorf("a name the book does not hold: %v", err)
	}
	if peer, err := a.Link.Reach(context.Background(), "nobody", "nowhere.invalid:47622"); code(err) != devices.Unknown.Code || peer != nil {
		t.Errorf("a name the book does not hold connected before it was refused: %v", err)
	}
}

// invariant: a Mac forgotten by the far door is refused at the next connection, though it was paired at the last.
func TestAForgottenMacIsRefusedAtItsNextConnection(t *testing.T) {
	a, b := pairedBuilds(t)
	if _, err := a.Reach(t, b, b.Name); err != nil {
		t.Fatal(err)
	}
	b.Forget(t, a.Name)
	if peer, err := a.Reach(t, b, b.Name); peer != nil || !refusedByTheDoor(err) {
		t.Errorf("a forgotten Mac reached b again: %v", err)
	}
}

// invariant: a device key that panics while the door signs the key exchange, before any key is proved, fails that one
// handshake and is told, never the process: the door answers the next connection as before.
func TestAKeyThatBreaksFailsOneHandshakeAndTheDoorServesOn(t *testing.T) {
	broke := make(chan error, 8)
	a := linktest.New(t, "studio", "0.42.0")
	b := linktest.New(t, "mini", "0.42.0", linktest.Option{Broke: func(err error) { broke <- err }})
	a.Pair(t, b, "")
	b.Pair(t, a, "")
	b.Key.Breaks.Store(true)
	if peer, err := a.Reach(t, b, b.Name); peer != nil || err == nil {
		t.Fatalf("a door whose key broke opened the link: %v", err)
	}
	select {
	case err := <-broke:
		if !strings.Contains(err.Error(), "the enclave broke while it signed") {
			t.Errorf("the door told %v", err)
		}
	default:
		t.Error("the door told nobody its key broke before the dialer heard the handshake fail")
	}
	b.Key.Breaks.Store(false)
	if peer, err := a.Reach(t, b, b.Name); peer == nil || err != nil {
		t.Errorf("the door served nothing after its key broke once: %v", err)
	}
}

// value: the door refused the dialer's key while both keys were being proved, before any channel opened.
func refusedByTheDoor(err error) bool {
	return err != nil && strings.Contains(err.Error(), "unable to authenticate")
}
