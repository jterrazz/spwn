package specs_test

import (
	"errors"
	"math/rand/v2"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/extensions/storage"
)

const tokenLetters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"

func token(r *rand.Rand, n int) string {
	b := make([]byte, n)
	for i := range b {
		b[i] = tokenLetters[r.IntN(len(tokenLetters))]
	}
	return string(b)
}

// value: one credential of each family the screen withholds, drawn anew; each issuer prefix is built by join, so no
// file holds a string a push protection reads as a token.
func credentials(r *rand.Rand) []string {
	return []string{
		"g" + "hp_" + token(r, 36),
		"github" + "_pat_" + token(r, 40),
		"sk-" + "ant-api03-" + token(r, 40),
		"AK" + "IA" + strings.ToUpper(token(r, 16)),
		"eyJ" + token(r, 20) + "." + token(r, 30) + "." + token(r, 20),
	}
}

// invariant: S4-13's property, held for the move: a credential typed where a plugin is named, written in the tool's
// settings where the place is read, or said by the disk when the move fails, reaches no output.
func TestNoCredentialReachesTheOutputOfAMove(t *testing.T) {
	e := storage.Extension()
	r := rand.New(rand.NewPCG(2026, 1201))
	type run struct {
		plain string
		on    *extensiontest.Machine
		args  []string
	}
	var runs []run
	move := []string{"storage", "move", "--on", mac, "npm", "--confirm", "npm"}
	for _, plain := range slices.Concat(credentials(r), credentials(r), credentials(r)) {
		runs = append(runs,
			run{plain, homed(t, e, npmHome), []string{"storage", "move", "--on", mac, plain, "--confirm", plain}},
			run{plain, homed(t, e, npmHome), []string{"storage", "move", "--on", mac, plain}},
			run{plain, homed(t, e, set(npmHome, plain)), move},
			run{plain, homed(t, e, set(npmHome, "/"+plain+"/npm")), move},
			run{plain, homed(t, e, set(npmHome, "${"+plain+"}/npm")), move},
			run{plain, extensiontest.NewMachine(mac, e).HomedFailing(laid(t, settled(t, npmHome)), errors.New("the disk said "+plain)), move},
		)
	}
	for i, each := range runs {
		_, answered, refused := each.on.Command(each.args...)
		if strings.Contains(answered, each.plain) || strings.Contains(refused, each.plain) {
			t.Errorf("run %d: the output carries the credential, %d bytes answered, %d refused", i, len(answered), len(refused))
		}
	}
}

// invariant: S4-13's property, held for the erase: a credential typed where a plugin is named, or said by the disk
// when the erase fails, reaches no output, the answer or the refusal a person reads.
func TestNoCredentialReachesTheOutputOfAnErase(t *testing.T) {
	e := storage.Extension()
	r := rand.New(rand.NewPCG(2026, 1130))
	type run struct {
		plain string
		on    *extensiontest.Machine
		args  []string
	}
	var runs []run
	for _, plain := range slices.Concat(credentials(r), credentials(r), credentials(r)) {
		runs = append(runs,
			run{plain, homed(t, e, npmHome), []string{"storage", "erase", "--on", mac, plain, "--confirm", plain}},
			run{plain, homed(t, e, npmHome), []string{"storage", "erase", "--on", mac, plain}},
			run{plain, extensiontest.NewMachine(mac, e).HomedFailing(laid(t, npmHome), errors.New("the disk said "+plain)), []string{"storage", "erase", "--on", mac, "npm", "--confirm", "npm"}},
		)
	}
	for i, each := range runs {
		_, answered, refused := each.on.Command(each.args...)
		if strings.Contains(answered, each.plain) || strings.Contains(refused, each.plain) {
			t.Errorf("run %d: the output carries the credential, %d bytes answered, %d refused", i, len(answered), len(refused))
		}
	}
}
