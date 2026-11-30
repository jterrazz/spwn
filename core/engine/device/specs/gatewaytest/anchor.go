package gatewaytest

import (
	"context"
	"testing"

	"spwn.sh/core/engine/device"
)

// invariant: every adapter of the anchor passes this suite, the fake included and the login keychain's once a run
// of it is handed in: open answers an anchor never written, and lock locks it as a keychain is locked.
func Anchor(t *testing.T, open func(t *testing.T) (anchor device.Anchor, lock func())) {
	ctx := context.Background()
	t.Run("an anchor never written keeps no head", func(t *testing.T) {
		anchor, _ := open(t)
		if head, kept, err := anchor.Read(ctx); err != nil || kept || head != (device.Head{}) {
			t.Errorf("got %v, %v, %v", head, kept, err)
		}
	})
	t.Run("a head written is the head read back", func(t *testing.T) {
		anchor, _ := open(t)
		written := device.Head{Generation: 1 << 53, Digest: "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945"}
		if err := anchor.Write(ctx, written); err != nil {
			t.Fatal(err)
		}
		if head, kept, err := anchor.Read(ctx); err != nil || !kept || head != written {
			t.Errorf("got %v, %v, %v", head, kept, err)
		}
	})
	t.Run("a locked anchor is an error, never no head", func(t *testing.T) {
		anchor, lock := open(t)
		if err := anchor.Write(ctx, device.Head{Generation: 2, Digest: "00"}); err != nil {
			t.Fatal(err)
		}
		lock()
		if _, kept, err := anchor.Read(ctx); err == nil || kept {
			t.Errorf("a locked anchor answered kept %v, %v", kept, err)
		}
		if err := anchor.Write(ctx, device.Head{Generation: 3, Digest: "00"}); err == nil {
			t.Error("a locked anchor took a head")
		}
	})
}
