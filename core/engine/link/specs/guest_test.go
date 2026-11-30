package specs

import (
	"context"
	"strings"
	"testing"

	"spwn.sh/core/engine/link/specs/linktest"
)

// invariant: a guest is dialed under the print of the host key pinned for it alone: no print, a print of another form,
// or a host that answers with any key but an ed25519 one of that print is refused before this Mac's key signs anything,
// and a dial over the network with no print pinned connects to nothing.
func TestAGuestIsDialedUnderItsPinnedHostKeyAloneAndNothingIsSignedBefore(t *testing.T) {
	ctx := context.Background()
	mac := linktest.New(t, "studio", "0.42.0")
	other := linktest.New(t, "intruder", "0.42.0")
	for _, c := range []struct{ name, print, says string }{
		{"no print pinned", "", "no host key is pinned"},
		{"a print of another form", "MD5:16:27:ac:a5:76:28:2d:36:63:1b:56:4d:eb:df:a6:48", "no host key is pinned"},
		{"a host answering with a key of another type", "SHA256:" + strings.Repeat("A", 43), "ssh: handshake failed"},
	} {
		t.Run(c.name, func(t *testing.T) {
			near, far := linktest.Pipe()
			go func() { _ = other.Link.Answer(ctx, far) }()
			shell, err := mac.Link.Guest(ctx, near, "admin", c.print)
			if shell != nil || err == nil || !strings.Contains(err.Error(), c.says) {
				t.Errorf("the guest was dialed: %v; want refused with %q", err, c.says)
			}
			if mac.Key.Signed != 0 {
				t.Errorf("this Mac's key signed %d times before the host key was proved", mac.Key.Signed)
			}
		})
	}
	if shell, err := mac.Link.ReachGuest(ctx, "nowhere.invalid:22", "admin", ""); shell != nil || err == nil || !strings.Contains(err.Error(), "no host key is pinned") {
		t.Errorf("a guest with no print pinned was reached over the network: %v", err)
	}
}
