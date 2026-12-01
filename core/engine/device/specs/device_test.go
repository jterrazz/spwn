package specs_test

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"reflect"
	"strings"
	"testing"
	"time"

	"spwn.sh/core/engine/device"
	"spwn.sh/core/engine/device/contract"
	"spwn.sh/core/engine/device/specs/fake"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
)

var families = []string{"devices", "machines", "needs"}

type mac struct {
	brick    device.Device
	shelf    *record.Process
	key      *fake.Key
	presence *fake.Presence
	anchor   *fake.Anchor
}

type clock struct{}

func (clock) Now() time.Time { return time.Date(2026, 11, 30, 6, 0, 0, 0, time.UTC) }

func newMac() *mac {
	m := &mac{shelf: record.InProcess(), key: fake.NewKey(), presence: &fake.Presence{Answer: device.Accepted}, anchor: &fake.Anchor{}}
	m.brick = device.Compose(device.Given{Shelf: m.shelf, Clock: clock{}, Families: func() []string { return families }, Key: m.key, Presence: m.presence, Anchor: m.anchor})
	return m
}

// value: the same Mac once its engine was quit and opened again: the same memory, key, sheet and keychain, and a
// brick composed anew, which remembers nothing it saw before.
func (m *mac) restarted() *mac {
	again := *m
	again.brick = device.Compose(device.Given{Shelf: m.shelf, Clock: clock{}, Families: func() []string { return families }, Key: m.key, Presence: m.presence, Anchor: m.anchor})
	return &again
}

func (m *mac) ask(t *testing.T, name string, in any) (any, error) {
	t.Helper()
	return ask(t, m.brick.Calls, confirmation.Given(context.Background()), name, in)
}

func ask(t *testing.T, handlers []call.Handler, ctx context.Context, name string, in any) (any, error) {
	t.Helper()
	raw, err := json.Marshal(in)
	if err != nil {
		t.Fatal(err)
	}
	for _, handler := range handlers {
		if handler.Meta().Name == name {
			if names := handler.Meta().Names; names != "" && confirmation.IsGiven(ctx) {
				ctx = confirmation.Named(ctx, call.Field(raw, names))
			}
			return handler.Invoke(ctx, raw, nil)
		}
	}
	t.Fatalf("no call %s", name)
	return nil, nil
}

func (m *mac) pair(t *testing.T, name, key, channels string) (contract.Row, error) {
	t.Helper()
	out, err := m.ask(t, "devices.pair", contract.PairInput{Name: name, Key: key, Channels: channels})
	row, _ := out.(contract.Row)
	return row, err
}

func (m *mac) list(t *testing.T) contract.Listing {
	t.Helper()
	out, err := m.ask(t, "devices.list", contract.ListInput{})
	if err != nil {
		t.Fatal(err)
	}
	return out.(contract.Listing)
}

func code(err error) failure.Code {
	var known *failure.Error
	if errors.As(err, &known) {
		return known.Mode.Code
	}
	return ""
}

func blob(line string) string { return strings.Fields(line)[1] }

func TestADeviceIsPairedByItsKeyAndKnownByItsFingerprintAlone(t *testing.T) {
	m := newMac()
	phone := fake.Device()
	row, err := m.pair(t, "phone", phone, "")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(row.Fingerprint, "SHA256:") || len(row.Fingerprint) != len("SHA256:")+43 || row.Paired != "2026-11-30T06:00:00Z" {
		t.Errorf("paired %+v", row)
	}
	if strings.Join(row.Channels, ",") != "devices,machines,needs" {
		t.Errorf("no channel named is every channel, sorted: got %v", row.Channels)
	}
	listing := m.list(t)
	if len(listing.Devices) != 1 || !reflect.DeepEqual(listing.Devices[0], row) || len(listing.Broken) != 0 || listing.Changed || listing.Unchecked {
		t.Errorf("listed %+v", listing)
	}
	own, _ := m.key.Public(context.Background())
	for what, said := range map[string]any{"the listing": listing, "the pairing": row} {
		printed, _ := json.Marshal(said)
		if bytes.Contains(printed, []byte(blob(phone))) || bytes.Contains(printed, []byte(blob(own))) {
			t.Errorf("%s prints a key: %s", what, printed)
		}
	}
	rows, _ := m.shelf.All(context.Background())
	for _, kept := range rows {
		if bytes.Contains(kept.Document, []byte(blob(phone))) {
			t.Errorf("the memory keeps the key itself: %s", kept.Document)
		}
	}
	shown, err := m.ask(t, "devices.show", contract.ShowInput{})
	if err != nil || !shown.(contract.Shown).This || shown.(contract.Shown).Fingerprint != listing.Fingerprint || listing.Fingerprint == "" {
		t.Errorf("this Mac shown %+v, %v", shown, err)
	}
}

// value: a key made by `ssh-keygen -t ed25519` for the proofs alone, and the fingerprint `ssh-keygen -l` printed for
// it.
const (
	vector      = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAICPvVbJFsgd9/YoR5xekLF66Etmz+QbEg9bW03ycfl2m phone"
	fingerprint = "SHA256:8AmOA7BN4SjyldY1YXK+fmy7q9smp0DheCHqJOHnKOY"
)

func TestTheFingerprintIsTheOneSshPrintsForTheKey(t *testing.T) {
	row, err := newMac().pair(t, "phone", vector, "")
	if err != nil || row.Fingerprint != fingerprint {
		t.Errorf("paired %+v, %v: the fingerprint is not %s", row, err, fingerprint)
	}
}

func TestAPairingIsRefusedByTheRuleItBreaksAndWritesNothing(t *testing.T) {
	m := newMac()
	phone := fake.Device()
	if _, err := m.pair(t, "phone", phone, "machines"); err != nil {
		t.Fatal(err)
	}
	own, _ := m.key.Public(context.Background())
	private := "-----BEGIN " + "OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAABG5vbmU=\n-----END " + "OPENSSH PRIVATE KEY-----"
	for _, refused := range []struct {
		why, name, key, channels string
		code                     failure.Code
	}{
		{"a name with a capital", "Phone2", fake.Device(), "", contract.BadName.Code},
		{"a name that reaches a path", "../mini", fake.Device(), "", contract.BadName.Code},
		{"a private key", "tablet", private, "", contract.BadKey.Code},
		{"a key with a byte left over", "tablet", "ssh-ed25519 " + blob(fake.Device()) + "AA==", "", contract.BadKey.Code},
		{"a key of another type", "tablet", "ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABAQ==", "", contract.BadKey.Code},
		{"a channel the program has not", "tablet", fake.Device(), "machines,vault", contract.BadChannels.Code},
		{"a channel named twice", "tablet", fake.Device(), "needs,needs", contract.BadChannels.Code},
		{"a name already paired", "phone", fake.Device(), "", contract.Duplicate.Code},
		{"a key already paired, under another name", "tablet", phone, "", contract.Duplicate.Code},
		{"this Mac's own key", "itself", own, "", contract.OwnKey.Code},
	} {
		writes := m.anchor.Writes
		_, err := m.pair(t, refused.name, refused.key, refused.channels)
		if code(err) != refused.code {
			t.Errorf("%s: got %v, want %s", refused.why, err, refused.code)
		}
		if err != nil && strings.Contains(err.Error(), "PRIVATE") {
			t.Errorf("%s: the refusal repeats the key: %v", refused.why, err)
		}
		if m.anchor.Writes != writes || len(m.list(t).Devices) != 1 {
			t.Errorf("%s: a refused pairing wrote", refused.why)
		}
	}
}

func TestTheOwnerIsAskedAtThisMacForEveryPairing(t *testing.T) {
	m := newMac()
	phone := fake.Device()
	m.presence.Answer = device.Declined
	if _, err := m.pair(t, "phone", phone, ""); code(err) != contract.PresenceRefused.Code {
		t.Errorf("declined: got %v", err)
	}
	m.presence.Answer = device.Absent
	if _, err := m.pair(t, "phone", phone, ""); code(err) != contract.NoPresence.Code {
		t.Errorf("nobody asked: got %v", err)
	}
	if m.anchor.Writes != 0 || m.key.Signed != 0 || len(m.list(t).Devices) != 0 {
		t.Errorf("a pairing the owner did not accept wrote or sealed: %d writes, %d seals", m.anchor.Writes, m.key.Signed)
	}
	m.presence.Answer = device.Accepted
	row, err := m.pair(t, "phone", phone, "")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := m.pair(t, "tablet", fake.Device(), ""); err != nil {
		t.Fatal(err)
	}
	if len(m.presence.Reasons) != 4 || !strings.Contains(m.presence.Reasons[2], "phone ("+row.Fingerprint+")") || strings.Contains(m.presence.Reasons[2], blob(phone)) {
		t.Errorf("asked %q", m.presence.Reasons)
	}
}

func TestAMacWithNoDeviceKeyPairsNothing(t *testing.T) {
	brick := device.Compose(device.Given{Shelf: record.InProcess(), Clock: clock{}, Families: func() []string { return families }})
	ctx := confirmation.Given(context.Background())
	if _, err := ask(t, brick.Calls, ctx, "devices.pair", contract.PairInput{Name: "phone", Key: fake.Device()}); code(err) != contract.NoKey.Code {
		t.Errorf("got %v", err)
	}
	listed, err := ask(t, brick.Calls, ctx, "devices.list", contract.ListInput{})
	if err != nil || listed.(contract.Listing).Fingerprint != "" || len(listed.(contract.Listing).Devices) != 0 {
		t.Errorf("listed %+v, %v", listed, err)
	}
}

// invariant: what the link asks of the key: this Mac signs with its device key alone, and a signature proves a
// message only for the key that made it, of that message; a device is found by the name this Mac gave it among the
// trusted. A Mac with no device key signs nothing.
func TestTheLinkIsAnsweredByTheKeyAndTheBookAlone(t *testing.T) {
	m := newMac()
	ctx := context.Background()
	line, signature, err := m.brick.Sign(ctx, []byte("a hello"))
	own, _ := m.key.Public(ctx)
	if err != nil || line != own {
		t.Fatalf("this Mac signs as %q, %v", line, err)
	}
	other, _ := fake.NewKey().Public(ctx)
	for _, c := range []struct {
		line, message string
		proves        bool
	}{{own, "a hello", true}, {own, "another hello", false}, {other, "a hello", false}, {fake.Device(), "a hello", false}, {"ecdsa-sha2-nistp256 AAAA", "a hello", false}} {
		if m.brick.Proves(c.line, []byte(c.message), signature) != c.proves {
			t.Errorf("%q of %q proves %v", c.line, c.message, !c.proves)
		}
	}
	mini := fake.NewKey()
	miniLine, _ := mini.Public(ctx)
	if _, err := m.pair(t, "mini", miniLine, ""); err != nil {
		t.Fatal(err)
	}
	if row, err := m.brick.Named(ctx, "mini"); err != nil || row.Name != "mini" || row.Fingerprint == "" {
		t.Errorf("mini is named %+v, %v", row, err)
	}
	if _, err := m.brick.Named(ctx, "laptop"); code(err) != contract.Unknown.Code {
		t.Errorf("a name never paired: %v", err)
	}
	bare := device.Compose(device.Given{Shelf: record.InProcess(), Clock: clock{}, Families: func() []string { return families }})
	if _, _, err := bare.Sign(ctx, []byte("a hello")); code(err) != contract.NoKey.Code {
		t.Errorf("a Mac with no device key signed: %v", err)
	}
}

func TestAnEntryWhoseSealFailsIsTrustedNowhereAndGivesWayWhenPairedAgain(t *testing.T) {
	m := newMac()
	phone := fake.Device()
	if _, err := m.pair(t, "phone", phone, ""); err != nil {
		t.Fatal(err)
	}
	forged := fake.NewKey()
	other := &mac{shelf: record.InProcess(), key: forged, presence: &fake.Presence{}, anchor: &fake.Anchor{}}
	other.brick = device.Compose(device.Given{Shelf: other.shelf, Clock: clock{}, Families: func() []string { return families }, Key: forged, Presence: other.presence, Anchor: other.anchor})
	intruder := fake.Device()
	if _, err := other.pair(t, "intruder", intruder, ""); err != nil {
		t.Fatal(err)
	}
	head, _ := other.anchor.Head()
	written, _, _ := other.shelf.Get(context.Background(), "device.book", "book")
	m.shelf.Plant("device.book", "book", written)
	m.anchor.Plant(head)
	listing := m.list(t)
	if len(listing.Devices) != 0 || len(listing.Broken) != 1 || listing.Broken[0].Name != "intruder" || listing.Changed {
		t.Errorf("a book sealed by another key: %+v", listing)
	}
	if _, err := m.brick.Admit(context.Background(), intruder, "machines"); code(err) != contract.Unpaired.Code {
		t.Errorf("an entry whose seal fails was admitted: %v", err)
	}
	if _, err := m.pair(t, "intruder", fake.Device(), ""); err != nil {
		t.Fatalf("a broken entry did not give way: %v", err)
	}
	if listing := m.list(t); len(listing.Devices) != 1 || len(listing.Broken) != 0 {
		t.Errorf("paired again over a broken entry: %+v", listing)
	}
}

func TestABookWrittenBackFromBeforeAForgettingIsTrustedNowhere(t *testing.T) {
	m := newMac()
	phone, tablet := fake.Device(), fake.Device()
	for name, key := range map[string]string{"phone": phone, "tablet": tablet} {
		if _, err := m.pair(t, name, key, ""); err != nil {
			t.Fatal(err)
		}
	}
	before, _, _ := m.shelf.Get(context.Background(), "device.book", "book")
	was, _ := m.anchor.Head()
	if _, err := m.ask(t, "devices.forget", contract.ForgetInput{Device: "phone"}); err != nil {
		t.Fatal(err)
	}
	if now, _ := m.anchor.Head(); now.Generation != was.Generation+1 {
		t.Errorf("the forgetting left the generation at %d, from %d", now.Generation, was.Generation)
	}
	m.shelf.Plant("device.book", "book", before)
	if _, err := m.ask(t, "devices.list", contract.ListInput{}); code(err) != contract.RolledBack.Code {
		t.Errorf("a copy from before, while the engine runs: %v", err)
	}
	m = m.restarted()
	listing := m.list(t)
	if !listing.Changed || len(listing.Devices) != 0 || len(listing.Broken) != 2 {
		t.Errorf("a copy from before: %+v", listing)
	}
	for _, key := range []string{phone, tablet} {
		if _, err := m.brick.Admit(context.Background(), key, "machines"); code(err) != contract.Unpaired.Code {
			t.Errorf("a device of a copy from before was admitted: %v", err)
		}
	}
	row, err := m.pair(t, "tablet", tablet, "")
	if err != nil {
		t.Fatal(err)
	}
	if listing := m.list(t); listing.Changed || len(listing.Devices) != 1 || !reflect.DeepEqual(listing.Devices[0], row) || len(listing.Broken) != 0 {
		t.Errorf("a pairing over a book this Mac did not write starts it again: %+v", listing)
	}
}

func TestABookAndItsHeadPutBackTogetherAreRefusedWhileTheEngineRuns(t *testing.T) {
	m := newMac()
	phone, tablet := fake.Device(), fake.Device()
	for name, key := range map[string]string{"phone": phone, "tablet": tablet} {
		if _, err := m.pair(t, name, key, ""); err != nil {
			t.Fatal(err)
		}
	}
	before, _, _ := m.shelf.Get(context.Background(), "device.book", "book")
	was, _ := m.anchor.Head()
	if _, err := m.ask(t, "devices.forget", contract.ForgetInput{Device: "phone"}); err != nil {
		t.Fatal(err)
	}
	m.shelf.Plant("device.book", "book", before)
	m.anchor.Plant(was)
	asked := len(m.presence.Reasons)
	for name, in := range map[string]any{
		"devices.list":   contract.ListInput{},
		"devices.show":   contract.ShowInput{Device: "phone"},
		"devices.pair":   contract.PairInput{Name: "laptop", Key: fake.Device()},
		"devices.forget": contract.ForgetInput{Device: "tablet"},
	} {
		if _, err := m.ask(t, name, in); code(err) != contract.RolledBack.Code {
			t.Errorf("%s over a book and a head put back together: %v", name, err)
		}
	}
	if _, err := m.brick.Admit(context.Background(), phone, "machines"); code(err) != contract.Unpaired.Code {
		t.Errorf("a device forgotten, then put back with its head, was admitted: %v", err)
	}
	if len(m.presence.Reasons) != asked {
		t.Errorf("a book put back asked the owner %d times", len(m.presence.Reasons)-asked)
	}
	alone := newMac()
	if _, err := alone.pair(t, "phone", fake.Device(), ""); err != nil {
		t.Fatal(err)
	}
	first, _ := alone.anchor.Head()
	if _, err := alone.pair(t, "tablet", fake.Device(), ""); err != nil {
		t.Fatal(err)
	}
	alone.anchor.Plant(first)
	if _, err := alone.ask(t, "devices.list", contract.ListInput{}); code(err) != contract.RolledBack.Code {
		t.Errorf("a head put back alone: %v", err)
	}
}

func TestABookThatCannotBeReadIsTrustedNowhereAndStartsAgainAtThePairing(t *testing.T) {
	m := newMac()
	phone := fake.Device()
	if _, err := m.pair(t, "phone", phone, ""); err != nil {
		t.Fatal(err)
	}
	m.shelf.Plant("device.book", "book", []byte(`{"kind":"device-book","generation":"one"}`))
	if listing := m.list(t); !listing.Changed || len(listing.Devices) != 0 {
		t.Errorf("a book that cannot be read: %+v", listing)
	}
	if _, err := m.brick.Admit(context.Background(), phone, "machines"); code(err) != contract.Unpaired.Code {
		t.Errorf("a device of a book that cannot be read was admitted: %v", err)
	}
	if _, err := m.pair(t, "phone", phone, ""); err != nil {
		t.Fatalf("a book that cannot be read was not started again: %v", err)
	}
	if listing := m.list(t); listing.Changed || len(listing.Devices) != 1 {
		t.Errorf("paired again over a book that could not be read: %+v", listing)
	}
}

func TestALockedKeychainChecksNothingAndWritesNothing(t *testing.T) {
	m := newMac()
	phone := fake.Device()
	if _, err := m.pair(t, "phone", phone, ""); err != nil {
		t.Fatal(err)
	}
	m.anchor.Locked = true
	listing := m.list(t)
	if !listing.Unchecked || listing.Changed || len(listing.Devices) != 0 {
		t.Errorf("listed %+v", listing)
	}
	if _, err := m.pair(t, "tablet", fake.Device(), ""); code(err) != contract.Unchecked.Code {
		t.Errorf("pair: %v", err)
	}
	if _, err := m.ask(t, "devices.forget", contract.ForgetInput{Device: "phone"}); code(err) != contract.Unchecked.Code {
		t.Errorf("forget: %v", err)
	}
	if _, err := m.brick.Admit(context.Background(), phone, "machines"); code(err) != contract.Unpaired.Code {
		t.Errorf("admitted by a book not checked: %v", err)
	}
	m.anchor.Locked, m.anchor.Unreadable = false, true
	asked, writes := len(m.presence.Reasons), m.anchor.Writes
	if _, err := m.pair(t, "tablet", fake.Device(), ""); code(err) != contract.Unchecked.Code {
		t.Errorf("pair over a head not read: %v", err)
	}
	if _, err := m.ask(t, "devices.forget", contract.ForgetInput{Device: "phone"}); code(err) != contract.Unchecked.Code {
		t.Errorf("forget over a head not read: %v", err)
	}
	if len(m.presence.Reasons) != asked || m.anchor.Writes != writes {
		t.Errorf("a book not checked asked the owner %d times and wrote %d heads", len(m.presence.Reasons)-asked, m.anchor.Writes-writes)
	}
	m.anchor.Unreadable = false
	if listing := m.list(t); listing.Unchecked || len(listing.Devices) != 1 {
		t.Errorf("unlocked: %+v", listing)
	}
}

func TestTheHeadIsWrittenBeforeTheBook(t *testing.T) {
	m := newMac()
	if _, err := m.pair(t, "phone", fake.Device(), ""); err != nil {
		t.Fatal(err)
	}
	before, _, _ := m.shelf.Get(context.Background(), "device.book", "book")
	var seen []byte
	m.anchor.OnWrite = func() { seen, _, _ = m.shelf.Get(context.Background(), "device.book", "book") }
	if _, err := m.pair(t, "tablet", fake.Device(), ""); err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(seen, before) {
		t.Errorf("the book moved before its head: %s", seen)
	}
}

func TestTheGenerationStopsAtTheLastAndAHeadPastItAnchorsNothing(t *testing.T) {
	m := newMac()
	if _, err := m.pair(t, "phone", fake.Device(), ""); err != nil {
		t.Fatal(err)
	}
	last := uint64(1 << 53)
	written, _, _ := m.shelf.Get(context.Background(), "device.book", "book")
	at := bytes.Replace(written, []byte(`"generation":"1"`), []byte(`"generation":"9007199254740992"`), 1)
	m.shelf.Plant("device.book", "book", at)
	m.anchor.Plant(device.Head{Generation: last, Digest: digest(t, m)})
	if listing := m.list(t); listing.Changed || len(listing.Devices) != 1 {
		t.Fatalf("a book at the last generation: %+v", listing)
	}
	if _, err := m.pair(t, "tablet", fake.Device(), ""); err != nil {
		t.Fatal(err)
	}
	head, _ := m.anchor.Head()
	if head.Generation != last {
		t.Errorf("a change wrote past the last generation: %d", head.Generation)
	}
	if listing := m.list(t); listing.Changed || len(listing.Devices) != 2 {
		t.Errorf("two books at the last generation are told apart by their digest: %+v", listing)
	}
	m.anchor.Plant(device.Head{Generation: last + 1, Digest: head.Digest})
	if listing := m.list(t); !listing.Changed || len(listing.Devices) != 0 {
		t.Errorf("a head past the last generation anchored a book: %+v", listing)
	}
}

// value: the digest of the book the memory holds, its generation and its entries, as a head anchors it.
func digest(t *testing.T, m *mac) string {
	t.Helper()
	written, _, _ := m.shelf.Get(context.Background(), "device.book", "book")
	var document contract.BookDocument
	if err := json.Unmarshal(written, &document); err != nil {
		t.Fatal(err)
	}
	encoded, err := json.Marshal(document)
	if err != nil {
		t.Fatal(err)
	}
	sum := sha256.Sum256(encoded)
	return hex.EncodeToString(sum[:])
}

func TestAForgottenDeviceReachesNothing(t *testing.T) {
	m := newMac()
	phone := fake.Device()
	if _, err := m.pair(t, "phone", phone, ""); err != nil {
		t.Fatal(err)
	}
	if _, err := m.brick.Admit(context.Background(), phone, "machines"); err != nil {
		t.Fatalf("a paired device was refused: %v", err)
	}
	if _, err := ask(t, m.brick.Calls, context.Background(), "devices.forget", contract.ForgetInput{Device: "phone"}); code(err) != confirmation.NameNeeded.Code {
		t.Errorf("a forgetting nobody confirmed: %v", err)
	}
	if _, err := m.ask(t, "devices.forget", contract.ForgetInput{Device: "tablet"}); code(err) != contract.Unknown.Code {
		t.Errorf("forget of a device never paired: %v", err)
	}
	if out, err := m.ask(t, "devices.forget", contract.ForgetInput{Device: "phone"}); err != nil || out.(contract.Forgot).Name != "phone" {
		t.Fatalf("forget: %+v, %v", out, err)
	}
	if _, err := m.brick.Admit(context.Background(), phone, "machines"); code(err) != contract.Unpaired.Code {
		t.Errorf("a forgotten device was admitted: %v", err)
	}
	if _, err := m.ask(t, "devices.show", contract.ShowInput{Device: "phone"}); code(err) != contract.Unknown.Code {
		t.Errorf("a forgotten device is shown: %v", err)
	}
}

type probe struct {
	name  string
	far   bool
	here  func(json.RawMessage) bool
	asked *[]contract.Row
}

func (p probe) Meta() call.Meta { return call.Meta{Name: p.name, Far: p.far, Here: p.here} }

// invariant: the door refuses a far call whose input names a path of the Mac that answers as `device.here-only`,
// before its handler runs, to a device paired for its channel and with the word given; the same call naming none is
// answered.
func TestNoDeviceReachesAPathOfTheMacThatAnswers(t *testing.T) {
	m := newMac()
	phone := fake.Device()
	if _, err := m.pair(t, "phone", phone, "machines"); err != nil {
		t.Fatal(err)
	}
	var asked []contract.Row
	here := func(in json.RawMessage) bool { return strings.Contains(string(in), `"/proof/`) }
	behind := m.brick.Door([]call.Handler{probe{name: "machines.cp", far: true, here: here, asked: &asked}})
	far := contract.Presenting(confirmation.Given(context.Background()), phone)
	_, err := ask(t, behind, far, "machines.cp", map[string]string{"source": "/proof/someone/.zshrc", "destination": "build:~/"})
	if code(err) != contract.HereOnly.Code || !strings.Contains(err.Error(), "a path of the Mac that answers") || len(asked) != 0 {
		t.Fatalf("a path of the Mac that answers, asked by a device paired for its channel: %v, reached %d", err, len(asked))
	}
	if out, err := ask(t, behind, far, "machines.cp", map[string]string{"source": "build:~/a", "destination": "build:~/b"}); err != nil || out != "answered" || len(asked) != 1 {
		t.Errorf("a far call naming no path of the Mac that answers: %v, %v", out, err)
	}
}

func (p probe) Invoke(ctx context.Context, _ json.RawMessage, _ func(any)) (any, error) {
	device, _ := contract.AdmittedFor(ctx)
	*p.asked = append(*p.asked, device)
	return "answered", nil
}

func TestThisMacIsShownWithEveryChannelADeviceMayBePairedFor(t *testing.T) {
	out, err := newMac().ask(t, "devices.show", contract.ShowInput{})
	if err != nil {
		t.Fatal(err)
	}
	if shown := out.(contract.Shown); !shown.This || !reflect.DeepEqual(shown.Channels, families) {
		t.Errorf("this Mac is shown as %+v, its channels %v", shown, families)
	}
}

func TestNoDeviceReadsOrChangesWhatThisMacTrusts(t *testing.T) {
	m := newMac()
	phone, tablet := fake.Device(), fake.Device()
	if _, err := m.pair(t, "phone", phone, "devices,machines"); err != nil {
		t.Fatal(err)
	}
	if _, err := m.pair(t, "tablet", tablet, ""); err != nil {
		t.Fatal(err)
	}
	behind := m.brick.Door(m.brick.Calls)
	far := contract.Presenting(confirmation.Given(context.Background()), phone)
	asked := map[string]any{
		"devices.list":   contract.ListInput{},
		"devices.show":   contract.ShowInput{Device: "tablet"},
		"devices.pair":   contract.PairInput{Name: "laptop", Key: fake.Device()},
		"devices.forget": contract.ForgetInput{Device: "tablet"},
	}
	for name, in := range asked {
		if _, err := ask(t, behind, far, name, in); code(err) != contract.HereOnly.Code {
			t.Errorf("%s asked by a device paired for its channel: %v", name, err)
		}
	}
	if listing := m.list(t); len(listing.Devices) != 2 || len(m.presence.Reasons) != 2 {
		t.Fatalf("a far call changed the book or asked the owner: %+v, asked %d times", listing, len(m.presence.Reasons))
	}
	if out, err := m.ask(t, "devices.forget", contract.ForgetInput{Device: "tablet"}); err != nil || out.(contract.Forgot).Name != "tablet" {
		t.Fatalf("a forgetting at this Mac: %+v, %v", out, err)
	}
	if _, err := m.brick.Admit(context.Background(), tablet, "machines"); code(err) != contract.Unpaired.Code {
		t.Errorf("a device forgotten at this Mac was admitted: %v", err)
	}
}

func TestAKeyThisMacDidNotPairIsRefusedOnEveryCall(t *testing.T) {
	m := newMac()
	phone := fake.Device()
	if _, err := m.pair(t, "phone", phone, "machines"); err != nil {
		t.Fatal(err)
	}
	var asked []contract.Row
	behind := m.brick.Door(append([]call.Handler{probe{name: "machines.list", far: true, asked: &asked}, probe{name: "needs.list", far: true, asked: &asked}, probe{name: "machines.reset", asked: &asked}}, m.brick.Calls...))
	ctx := context.Background()
	for _, handler := range behind {
		name := handler.Meta().Name
		if _, err := ask(t, behind, ctx, name, struct{}{}); code(err) != contract.Unpaired.Code {
			t.Errorf("%s asked with no key: %v", name, err)
		}
		if _, err := ask(t, behind, contract.Presenting(ctx, fake.Device()), name, struct{}{}); code(err) != contract.Unpaired.Code {
			t.Errorf("%s asked by a key never paired: %v", name, err)
		}
		if _, err := ask(t, behind, contract.Presenting(ctx, "ssh-ed25519 "+blob(phone)+"AA=="), name, struct{}{}); code(err) != contract.Unpaired.Code {
			t.Errorf("%s asked by no key at all: %v", name, err)
		}
	}
	if _, err := ask(t, behind, contract.Presenting(ctx, phone), "needs.list", struct{}{}); code(err) != contract.ChannelOff.Code {
		t.Errorf("a channel the device was not paired for: %v", err)
	}
	if _, err := ask(t, behind, contract.Presenting(ctx, phone), "machines.reset", struct{}{}); code(err) != contract.HereOnly.Code {
		t.Errorf("a call not marked far, of a channel the device was paired for: %v", err)
	}
	if len(asked) != 0 {
		t.Fatalf("a refused call reached its handler %d times", len(asked))
	}
	renamed := strings.Fields(phone)[0] + " " + blob(phone) + " mini-of-someone-else"
	out, err := ask(t, behind, contract.Presenting(ctx, renamed), "machines.list", struct{}{})
	if err != nil || out != "answered" || len(asked) != 1 || asked[0].Name != "phone" {
		t.Errorf("a paired device on its channel: %v, %v, asked as %+v", out, err, asked)
	}
}
