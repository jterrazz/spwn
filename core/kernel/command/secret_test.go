package command_test

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"math/rand/v2"
	"strings"
	"testing"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/secret"
)

var (
	leaked = failure.Mode{Code: "specimen.leaked", Type: failure.Failed, When: "the tool refused", Repair: "ask it again"}
	inner  = failure.Mode{Code: "specimen.inner", Type: failure.Refused, When: "the inner step refused", Repair: "fix the inner step"}
)

type asking struct{}

type noted struct {
	Note string       `json:"note"`
	Key  secret.Value `json:"key"`
}

// value: one secret as a test makes it: the words it is written in, and the part of them that must never cross.
type shaped struct {
	family, words, plain string
}

const (
	alnum = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"
	upper = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
)

func drawn(r *rand.Rand, from string, n int) string {
	b := make([]byte, n)
	for i := range b {
		b[i] = from[r.IntN(len(from))]
	}
	return string(b)
}

// value: a run that mixes upper case, lower case and digits, as a token does whatever drew it.
func mixedRun(r *rand.Rand, n int) string {
	return "A" + drawn(r, alnum, n-3) + "z7"
}

// value: one secret of each family the screen withholds, its body drawn anew each round; every issuer prefix is
// built by join, so no file of the repository holds a string a push protection reads as a token.
func secrets(r *rand.Rand) []shaped {
	password := drawn(r, alnum, 10) + "Q9x"
	issuer := []shaped{
		{family: "GitHub", plain: "g" + "hp_" + drawn(r, alnum, 36)},
		{family: "GitHub fine-grained", plain: "github" + "_pat_" + drawn(r, alnum, 40)},
		{family: "Anthropic", plain: "sk-" + "ant-api03-" + drawn(r, alnum, 40)},
		{family: "Slack", plain: "xo" + "xb-" + drawn(r, "0123456789", 12) + "-" + drawn(r, alnum, 24)},
		{family: "AWS", plain: "AK" + "IA" + drawn(r, upper, 16)},
		{family: "a JWT", plain: "eyJ" + drawn(r, alnum, 20) + "." + drawn(r, alnum, 30) + "." + drawn(r, alnum, 20)},
		{family: "a mixed run", plain: mixedRun(r, 32+r.IntN(30))},
		{family: "a private key", plain: "-----BEGIN OPENSSH " + "PRIVATE KEY-----\n" + drawn(r, alnum, 64) + "\n-----END OPENSSH " + "PRIVATE KEY-----"},
	}
	for i := range issuer {
		issuer[i].words = issuer[i].plain
	}
	return append(issuer,
		shaped{family: "a URL's password", words: "https://bot:" + password + "@git.example/o/r", plain: password},
		shaped{family: "an Authorization header", words: "Authorization: Bearer " + password, plain: password},
		shaped{family: "a query named for a token", words: "GET /hook?id=4&access_token=" + password + " 401", plain: password},
	)
}

// value: every place a failure takes words from: its subject, the words of its cause, a declared failure its cause
// holds, and the failure a watch ends with after a document that holds the secret as a value; each call fails with
// the words it is made with.
func failing(words string) []call.Handler {
	return []call.Handler{
		call.Bind(call.Declaration[asking, struct{}]{Name: "specimen.subject", Summary: "Fail about the words.", Example: "specimen subject", Errors: []failure.Mode{leaked}}, func(context.Context, asking) (struct{}, error) {
			return struct{}{}, leaked.Of("the step " + words)
		}),
		call.Bind(call.Declaration[asking, struct{}]{Name: "specimen.cause", Summary: "Fail because of the words.", Example: "specimen cause", Errors: []failure.Mode{leaked}}, func(context.Context, asking) (struct{}, error) {
			return struct{}{}, leaked.Because("the step", errors.New("the tool said: "+words+" and stopped"))
		}),
		call.Bind(call.Declaration[asking, struct{}]{Name: "specimen.held", Summary: "Fail by a failure held.", Example: "specimen held", Errors: []failure.Mode{leaked}}, func(context.Context, asking) (struct{}, error) {
			return struct{}{}, leaked.Because("the step", fmt.Errorf("asked twice: %w", inner.Because(words, errors.New(words))))
		}),
		call.BindWatch(call.Declaration[asking, noted]{Name: "specimen.progress", Summary: "Say the progress, then fail.", Example: "specimen progress", Errors: []failure.Mode{leaked}}, func(_ context.Context, _ asking, each func(noted)) error {
			each(noted{Note: "signed in", Key: secret.Hold("vault:deploy-token", []byte(words))})
			return leaked.Of(words)
		}),
	}
}

// value: the calls across a connection whose answering end is recorded byte for byte, each line before the other end
// can read it, so the record is whole once the call returns.
func recorded(handlers []call.Handler, wire *bytes.Buffer) []call.Handler {
	remote := make([]call.Handler, len(handlers))
	for i, handler := range handlers {
		remote[i] = command.Remote(handler.Meta(), func() (io.ReadWriteCloser, error) {
			here, there := pipe()
			go func() {
				defer there.Close()
				_ = command.Serve(context.Background(), struct {
					io.Reader
					io.Writer
				}{there, io.MultiWriter(wire, there)}, handlers)
			}()
			return here, nil
		})
	}
	return remote
}

// invariant: the one property of the boundary: whatever secret a failure is made with, in its subject, in the words of
// its cause, in a failure its cause holds, or after a watch said a document holding it as a value, no byte of it
// crosses a contract: not on the wire, not in the failure read back on the other side, not in a failure read in this
// process, and not in what a face is handed to print. Its code, its sentence and its repair cross whole. The secrets
// are drawn anew every round, from each family the screen knows.
func TestNoSecretShapeCrossesTheBoundaryOfAFailure(t *testing.T) {
	r := rand.New(rand.NewPCG(2026, 1130))
	var drawnSecrets []shaped
	for range 40 {
		drawnSecrets = append(drawnSecrets, secrets(r)...)
	}
	for _, s := range drawnSecrets {
		var wire bytes.Buffer
		calls := failing(s.words)
		across := recorded(calls, &wire)
		program := command.Program{Name: "demo", Calls: calls}
		for i, handler := range calls {
			name := handler.Meta().Name
			_, local := handler.Invoke(context.Background(), nil, func(any) {})
			wire.Reset()
			var each []string
			_, remote := across[i].Invoke(context.Background(), nil, func(document any) { each = append(each, fmt.Sprint(document)) })
			_, _, refused := program.Told(context.Background(), strings.Split(name, "."))
			for where, said := range map[string]string{
				"the wire":                   wire.String(),
				"the failure here":           said(local),
				"the failure over there":     said(remote),
				"the documents of the watch": strings.Join(each, " "),
				"what a face is handed":      refused,
			} {
				if strings.Contains(said, s.plain) {
					t.Fatalf("%s, %s: %s carries the secret: %s", s.family, name, where, said)
				}
			}
			for _, err := range []error{local, remote} {
				if e := failure.From(err); e.Mode != leaked || !strings.Contains(e.Error(), secret.Marker) {
					t.Fatalf("%s, %s: the failure did not cross whole with the secret withheld: %+v", s.family, name, e.Mode)
				}
			}
		}
	}
}

// value: every word a failure says, as a reader on either side reads it: its whole sentence, its subject, the words of
// its cause, and the same of each failure its cause holds.
func said(err error) string {
	var words []string
	for e := failure.From(err); e != nil; {
		words = append(words, e.Error(), e.Subject, e.Said())
		var held *failure.Error
		if e.Cause == nil || !errors.As(e.Cause, &held) {
			break
		}
		e = held
	}
	return strings.Join(words, " | ")
}
