package specs_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"slices"
	"testing"
	"time"

	devices "spwn.sh/core/engine/device/contract"
	"spwn.sh/core/engine/vault"
	"spwn.sh/core/engine/vault/contract"
	"spwn.sh/core/engine/vault/specs/fake"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
)

// value: a token of the shape GitHub issues, made of words no screen withholds alone, so a proof reads it whole
// wherever it leaked.
var typed = []byte("ghp_" + "Vau1tS3cr3tN0tPr1nt3dAnywh3r3xyz0123")

type mac struct {
	vault    vault.Vault
	shelf    *record.Process
	keychain *fake.Keychain
	field    *fake.Field
	presence *fake.Presence
	machines []string
}

type clock struct{}

func (clock) Now() time.Time { return time.Date(2026, 11, 30, 6, 0, 0, 0, time.UTC) }

func newMac() *mac {
	m := &mac{shelf: record.InProcess(), keychain: &fake.Keychain{}, field: &fake.Field{Typing: typed}, presence: &fake.Presence{Answer: vault.Accepted}, machines: []string{"build", "web"}}
	m.vault = vault.Compose(vault.Given{
		Shelf: m.shelf, Clock: clock{}, Keychain: m.keychain, Field: m.field, Presence: m.presence,
		SignIns:  fake.SignIns{"github": []byte("gho_" + "S1gnedInT0kenOfTh1sMacOnly0123456789")},
		Machines: func(context.Context) ([]string, error) { return m.machines, nil },
	})
	return m
}

func ask(t *testing.T, handlers []call.Handler, ctx context.Context, name string, in any) (any, error) {
	t.Helper()
	raw, err := json.Marshal(in)
	if err != nil {
		t.Fatal(err)
	}
	for _, handler := range handlers {
		if handler.Meta().Name == name {
			return handler.Invoke(ctx, raw, nil)
		}
	}
	t.Fatalf("no call %s", name)
	return nil, nil
}

func (m *mac) ask(t *testing.T, name string, in any) (any, error) {
	t.Helper()
	return ask(t, m.vault.Calls, confirmation.Given(context.Background()), name, in)
}

func (m *mac) must(t *testing.T, name string, in any) any {
	t.Helper()
	out, err := m.ask(t, name, in)
	if err != nil {
		t.Fatalf("%s: %v", name, err)
	}
	return out
}

func (m *mac) list(t *testing.T) contract.Listing {
	t.Helper()
	return m.must(t, "vault.list", contract.ListInput{}).(contract.Listing)
}

func code(err error) failure.Code {
	var known *failure.Error
	if errors.As(err, &known) {
		return known.Mode.Code
	}
	return ""
}

func TestTheVaultStartsEmpty(t *testing.T) {
	if listing := newMac().list(t); listing.Secrets == nil || len(listing.Secrets) != 0 {
		t.Errorf("a new vault lists %+v", listing)
	}
}

func TestASecretIsTypedAtThisMacKeptInTheKeychainAndNamedInTheBook(t *testing.T) {
	m := newMac()
	row := m.must(t, "vault.add", contract.AddInput{Name: "deploy-token"}).(contract.Row)
	if row.Name != "deploy-token" || row.Kind != "token" || row.Added != "2026-11-30T06:00:00Z" || row.Granted == nil || len(row.Granted) != 0 {
		t.Errorf("the secret kept reads %+v", row)
	}
	if len(m.field.Reasons) != 1 || !bytes.Contains([]byte(m.field.Reasons[0]), []byte("deploy-token")) {
		t.Errorf("the field was shown %v", m.field.Reasons)
	}
	if items := m.keychain.Items(); !slices.Equal(items, []string{"vault.deploy-token"}) {
		t.Errorf("the keychain holds %v", items)
	}
	m.must(t, "vault.add", contract.AddInput{Name: "gh", FromSignIn: "github", Kind: "key"})
	if len(m.field.Reasons) != 1 {
		t.Errorf("a sign-in of this Mac asked for a field: %v", m.field.Reasons)
	}
	if listing := m.list(t); len(listing.Secrets) != 2 || listing.Secrets[1].Kind != "key" {
		t.Errorf("the vault lists %+v", listing)
	}
}

func TestNoValueIsInAnAnswerTheBookOrAPlan(t *testing.T) {
	m := newMac()
	m.must(t, "vault.add", contract.AddInput{Name: "deploy-token", Kind: "password"})
	m.must(t, "vault.grant", contract.GrantInput{Secret: "deploy-token", To: "build"})
	var said [][]byte
	for _, asked := range []struct {
		name string
		in   any
	}{
		{"vault.list", contract.ListInput{}},
		{"vault.revoke", contract.RevokeInput{Secret: "deploy-token", From: "build"}},
		{"vault.remove", contract.RemoveInput{Secret: "deploy-token"}},
	} {
		out := m.must(t, asked.name, asked.in)
		written, _ := json.Marshal(out)
		said = append(said, written)
	}
	planned, err := ask(t, m.vault.Calls, call.Planning(confirmation.Given(context.Background())), "vault.add", contract.AddInput{Name: "other"})
	if err != nil {
		t.Fatal(err)
	}
	written, _ := json.Marshal(planned)
	said = append(said, written)
	rows, err := m.shelf.All(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	for _, row := range rows {
		said = append(said, row.Document)
	}
	for _, words := range said {
		if bytes.Contains(words, typed) {
			t.Errorf("a value is in %s", words)
		}
	}
}

func TestAnAdditionIsRefusedByTheRuleItBreaksAndKeepsNothing(t *testing.T) {
	m := newMac()
	m.must(t, "vault.add", contract.AddInput{Name: "kept"})
	locked := newMac()
	locked.keychain.Locked = true
	blank := newMac()
	blank.field.Typing = nil
	absent := vault.Compose(vault.Given{Shelf: record.InProcess(), Clock: clock{}})
	for does, c := range map[string]struct {
		calls []call.Handler
		in    contract.AddInput
		want  failure.Code
	}{
		"a name of capitals":          {m.vault.Calls, contract.AddInput{Name: "Deploy"}, contract.BadName.Code},
		"a kind of no list":           {m.vault.Calls, contract.AddInput{Name: "other", Kind: "certificate"}, contract.BadKind.Code},
		"a name kept already":         {m.vault.Calls, contract.AddInput{Name: "kept"}, contract.Duplicate.Code},
		"a sign-in this Mac lacks":    {m.vault.Calls, contract.AddInput{Name: "other", FromSignIn: "gitlab"}, contract.NoSignIn.Code},
		"a locked keychain":           {locked.vault.Calls, contract.AddInput{Name: "other"}, contract.NoKeychain.Code},
		"nothing typed":               {blank.vault.Calls, contract.AddInput{Name: "other"}, contract.Blank.Code},
		"a build that shows no field": {absent.Calls, contract.AddInput{Name: "other"}, contract.NoField.Code},
	} {
		if _, err := ask(t, c.calls, confirmation.Given(context.Background()), "vault.add", c.in); code(err) != c.want {
			t.Errorf("%s: %v, want %s", does, err, c.want)
		}
	}
	for _, kept := range []*mac{m, locked, blank} {
		if listing := kept.list(t); len(listing.Secrets) > 1 {
			t.Errorf("a refused addition was kept: %+v", listing)
		}
	}
	if listing := locked.list(t); len(listing.Secrets) != 0 {
		t.Errorf("a secret the keychain did not keep is named: %+v", listing)
	}
}

func TestTheOwnerIsAskedAtThisMacForEveryGrant(t *testing.T) {
	m := newMac()
	m.must(t, "vault.add", contract.AddInput{Name: "deploy-token"})
	m.must(t, "vault.grant", contract.GrantInput{Secret: "deploy-token", To: "web"})
	m.must(t, "vault.revoke", contract.RevokeInput{Secret: "deploy-token", From: "web"})
	m.must(t, "vault.grant", contract.GrantInput{Secret: "deploy-token", To: "web"})
	if len(m.presence.Asked) != 2 {
		t.Errorf("the owner was asked %d times for two grants", len(m.presence.Asked))
	}
	for does, c := range map[string]struct {
		answer vault.Answer
		in     contract.GrantInput
		want   failure.Code
	}{
		"a secret the vault does not keep": {vault.Accepted, contract.GrantInput{Secret: "gone", To: "build"}, contract.Unknown.Code},
		"a machine of another Mac":         {vault.Accepted, contract.GrantInput{Secret: "deploy-token", To: "far-mac-build"}, contract.UnknownMachine.Code},
		"a grant made already":             {vault.Accepted, contract.GrantInput{Secret: "deploy-token", To: "web"}, contract.AlreadyGranted.Code},
		"the owner declined":               {vault.Declined, contract.GrantInput{Secret: "deploy-token", To: "build"}, contract.PresenceRefused.Code},
		"nobody could be asked":            {vault.Absent, contract.GrantInput{Secret: "deploy-token", To: "build"}, contract.NoPresence.Code},
	} {
		m.presence.Answer = c.answer
		if _, err := m.ask(t, "vault.grant", c.in); code(err) != c.want {
			t.Errorf("%s: %v, want %s", does, err, c.want)
		}
	}
	if granted := m.list(t).Secrets[0].Granted; !slices.Equal(granted, []string{"web"}) {
		t.Errorf("a refused grant was written: %v", granted)
	}
}

func TestARevokedGrantStopsTheNextDelivery(t *testing.T) {
	m := newMac()
	ctx := context.Background()
	m.must(t, "vault.add", contract.AddInput{Name: "deploy-token"})
	if _, err := m.vault.Deliver(ctx, "build", "deploy-token"); code(err) != contract.NotGranted.Code {
		t.Errorf("a secret reached a machine never granted it: %v", err)
	}
	m.must(t, "vault.grant", contract.GrantInput{Secret: "deploy-token", To: "build"})
	delivered, err := m.vault.Deliver(ctx, "build", "deploy-token")
	if err != nil || !bytes.Equal(delivered.Reveal(), typed) {
		t.Fatalf("the granted machine received nothing: %v", err)
	}
	if printed, _ := json.Marshal(delivered); bytes.Contains(printed, typed) {
		t.Errorf("a delivered value marshals in clear: %s", printed)
	}
	m.must(t, "vault.revoke", contract.RevokeInput{Secret: "deploy-token", From: "build"})
	if _, err := m.vault.Deliver(ctx, "build", "deploy-token"); code(err) != contract.NotGranted.Code {
		t.Errorf("a revoked grant still delivers: %v", err)
	}
	if _, err := m.ask(t, "vault.revoke", contract.RevokeInput{Secret: "deploy-token", From: "build"}); code(err) != contract.NotGranted.Code {
		t.Errorf("a grant revoked twice: %v", err)
	}
	if _, err := m.ask(t, "vault.revoke", contract.RevokeInput{Secret: "gone", From: "build"}); code(err) != contract.Unknown.Code {
		t.Errorf("a revoke of a secret the vault does not keep: %v", err)
	}
}

func TestADeliveryReachesAMachineOfThisMacAloneAskedHere(t *testing.T) {
	m := newMac()
	ctx := context.Background()
	m.must(t, "vault.add", contract.AddInput{Name: "deploy-token"})
	m.must(t, "vault.grant", contract.GrantInput{Secret: "deploy-token", To: "build"})
	if _, err := m.vault.Deliver(devices.Presenting(ctx, "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIStandInOfAPhoneKey"), "build", "deploy-token"); code(err) != contract.Far.Code {
		t.Errorf("a delivery asked through the link: %v", err)
	}
	m.machines = []string{"web"}
	if _, err := m.vault.Deliver(ctx, "build", "deploy-token"); code(err) != contract.UnknownMachine.Code {
		t.Errorf("a machine no longer of this Mac received the secret: %v", err)
	}
	m.machines = []string{"build", "web"}
	m.keychain.Locked = true
	if _, err := m.vault.Deliver(ctx, "build", "deploy-token"); code(err) != contract.NoKeychain.Code {
		t.Errorf("a locked keychain delivered: %v", err)
	}
}

func TestARemovalEndsEveryGrantAndLeavesTheVaultWhenTheKeychainRefuses(t *testing.T) {
	m := newMac()
	m.must(t, "vault.add", contract.AddInput{Name: "deploy-token"})
	m.must(t, "vault.grant", contract.GrantInput{Secret: "deploy-token", To: "build"})
	m.must(t, "vault.grant", contract.GrantInput{Secret: "deploy-token", To: "web"})
	m.keychain.Refusing = true
	if _, err := m.ask(t, "vault.remove", contract.RemoveInput{Secret: "deploy-token"}); code(err) != contract.NoKeychain.Code {
		t.Errorf("a removal past a keychain out of reach: %v", err)
	}
	if len(m.list(t).Secrets) != 1 {
		t.Fatal("a refused removal changed the book")
	}
	m.keychain.Refusing = false
	removed := m.must(t, "vault.remove", contract.RemoveInput{Secret: "deploy-token"}).(contract.Removed)
	if !slices.Equal(removed.Ended, []string{"build", "web"}) || len(m.keychain.Items()) != 0 || len(m.list(t).Secrets) != 0 {
		t.Errorf("the removal reads %+v, the keychain holds %v", removed, m.keychain.Items())
	}
	if _, err := m.vault.Deliver(context.Background(), "build", "deploy-token"); code(err) != contract.Unknown.Code {
		t.Errorf("a removed secret delivers: %v", err)
	}
	if _, err := m.ask(t, "vault.remove", contract.RemoveInput{Secret: "deploy-token"}); code(err) != contract.Unknown.Code {
		t.Errorf("a removal of a secret the vault does not keep: %v", err)
	}
}

func TestARemovalAndARevokeAskForTheWord(t *testing.T) {
	m := newMac()
	m.must(t, "vault.add", contract.AddInput{Name: "deploy-token"})
	m.must(t, "vault.grant", contract.GrantInput{Secret: "deploy-token", To: "build"})
	ctx := context.Background()
	if _, err := ask(t, m.vault.Calls, ctx, "vault.revoke", contract.RevokeInput{Secret: "deploy-token", From: "build"}); code(err) == "" {
		t.Errorf("a revoke ran with no word: %v", err)
	}
	if _, err := ask(t, m.vault.Calls, ctx, "vault.remove", contract.RemoveInput{Secret: "deploy-token"}); code(err) == "" {
		t.Errorf("a removal ran with no word: %v", err)
	}
	if listing := m.list(t); len(listing.Secrets) != 1 || len(listing.Secrets[0].Granted) != 1 {
		t.Errorf("a call with no word changed the vault: %+v", listing)
	}
}

// invariant: a grant is never written from afar: no call of the vault is marked `Far`, so each is local, which the door
// of `device` refuses to every device it admits, whatever channels it was paired for, and no channel opens.
func TestEveryCallOfTheVaultIsAnsweredAtThisMacAlone(t *testing.T) {
	m := newMac()
	if len(m.vault.Calls) != 5 {
		t.Fatalf("the vault answers %d calls", len(m.vault.Calls))
	}
	for _, handler := range m.vault.Calls {
		if handler.Meta().Far {
			t.Errorf("%s may be asked from afar", handler.Meta().Name)
		}
	}
}
