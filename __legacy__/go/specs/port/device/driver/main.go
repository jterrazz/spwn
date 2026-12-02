package main

import (
	"bytes"
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"

	"spwn.sh/core/engine/device/contract"
	"spwn.sh/core/engine/device/specs/fake"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
)

// value: the marker of a throwaway guest, the one kind of machine the real ssh-keygen runs on for a proof.
const marker = "/var/tmp/spwn-proof-guest"

// value: one public key line and what each reader answers of it: the fingerprint `ssh-keygen -lf` prints, empty
// when ssh-keygen refuses or never read it, and the oracle's, the fingerprint of the row it pairs or the code it
// refuses by.
type answered struct {
	Why    string `json:"why"`
	Line   string `json:"line"`
	SSH    string `json:"ssh"`
	Oracle string `json:"oracle"`
}

func run(dir string, name string, args ...string) (string, error) {
	command := exec.Command(name, args...)
	command.Dir = dir
	command.Env = []string{"HOME=" + dir, "PATH=/usr/bin:/bin"}
	out, err := command.Output()
	return string(out), err
}

// value: a key made by the real ssh-keygen in a folder of the proof's own, its public line, and the fingerprint
// ssh-keygen prints for it.
func made(dir, kind, bits string, n int) (string, string, error) {
	file := filepath.Join(dir, fmt.Sprintf("%s-%s-%d", kind, bits, n))
	args := []string{"-q", "-t", kind, "-N", "", "-C", fmt.Sprintf("owner@device-%d", n), "-f", file}
	if bits != "" {
		args = append(args, "-b", bits)
	}
	if _, err := run(dir, "/usr/bin/ssh-keygen", args...); err != nil {
		return "", "", err
	}
	public, err := os.ReadFile(file + ".pub")
	if err != nil {
		return "", "", err
	}
	printed, err := run(dir, "/usr/bin/ssh-keygen", "-l", "-f", file+".pub")
	if err != nil {
		return "", "", err
	}
	fields := strings.Fields(printed)
	if len(fields) < 2 {
		return "", "", errors.New("ssh-keygen printed no fingerprint")
	}
	return strings.TrimSpace(string(public)), fields[1], nil
}

// value: what ssh-keygen prints of a line handed to it as a file, empty when it refuses it.
func printed(dir, line string, n int) string {
	file := filepath.Join(dir, fmt.Sprintf("line-%d.pub", n))
	if err := os.WriteFile(file, []byte(line+"\n"), 0o600); err != nil {
		return ""
	}
	out, err := run(dir, "/usr/bin/ssh-keygen", "-l", "-f", file)
	fields := strings.Fields(out)
	if err != nil || len(fields) < 2 {
		return ""
	}
	return fields[1]
}

const bom = "\xef\xbb\xbf"

func field(out, value []byte) []byte {
	out = binary.BigEndian.AppendUint32(out, uint32(len(value)))
	return append(out, value...)
}

func blob(line string) []byte {
	decoded, _ := base64.StdEncoding.DecodeString(strings.Fields(line)[1])
	return decoded
}

func enclave(point []byte) string {
	return "ecdsa-sha2-nistp256 " + base64.StdEncoding.EncodeToString(field(field(field(nil, []byte("ecdsa-sha2-nistp256")), []byte("nistp256")), point))
}

// value: the lines a hostile or careless hand writes, each made from a real key: bytes left over, a blob cut short,
// the base64 of the web, no padding, other separators, another curve, and points that are no point of the curve.
func hostile(ed, ec string) [][2]string {
	edBlob, ecBlob := blob(ed), blob(ec)
	point := ecBlob[len(ecBlob)-65:]
	offCurve := bytes.Clone(point)
	offCurve[64] ^= 1
	p := elliptic.P256().Params().P.FillBytes(make([]byte, 32))
	pastPrime := append(append([]byte{4}, p...), point[33:]...)
	compressed := append([]byte{2}, point[1:33]...)
	infinity := make([]byte, 65)
	infinity[0] = 4
	edEncoded := strings.Fields(ed)[1]
	return [][2]string{
		{"an ed25519 key with a byte left over", "ssh-ed25519 " + base64.StdEncoding.EncodeToString(append(bytes.Clone(edBlob), 0))},
		{"an ed25519 key cut short", "ssh-ed25519 " + base64.StdEncoding.EncodeToString(edBlob[:len(edBlob)-1])},
		{"an ed25519 key under the enclave's type", "ecdsa-sha2-nistp256 " + edEncoded},
		{"an ed25519 key in the base64 of the web", "ssh-ed25519 " + base64.URLEncoding.EncodeToString(edBlob)},
		{"an ed25519 key with no padding", "ssh-ed25519 " + strings.TrimRight(edEncoded, "=")},
		{"an ed25519 key after a tab", "ssh-ed25519\t" + edEncoded + "\towner"},
		{"an ed25519 key after a next line", "ssh-ed25519\u0085" + edEncoded},
		{"an ed25519 key after a byte order mark", "ssh-ed25519" + string(rune(0xfeff)) + edEncoded},
		{"an ed25519 key after a no-break space", "ssh-ed25519 " + edEncoded},
		{"an ed25519 key after an ideographic space", "ssh-ed25519　" + edEncoded},
		{"an ed25519 key with its type alone", "ssh-ed25519"},
		{"an ed25519 key whose type carries a byte order mark", "ssh-ed25519 " + base64.StdEncoding.EncodeToString(field(field(nil, []byte(bom+"ssh-ed25519")), edBlob[len(edBlob)-32:]))},
		{"an enclave key whose type carries a byte order mark", "ecdsa-sha2-nistp256 " + base64.StdEncoding.EncodeToString(field(field(field(nil, []byte(bom+"ecdsa-sha2-nistp256")), []byte("nistp256")), point))},
		{"an enclave key whose curve name carries a byte order mark", "ecdsa-sha2-nistp256 " + base64.StdEncoding.EncodeToString(field(field(field(nil, []byte("ecdsa-sha2-nistp256")), []byte(bom+"nistp256")), point))},
		{"an enclave key with a byte left over", "ecdsa-sha2-nistp256 " + base64.StdEncoding.EncodeToString(append(bytes.Clone(ecBlob), 0))},
		{"an enclave key off its curve", enclave(offCurve)},
		{"an enclave key past the prime", enclave(pastPrime)},
		{"an enclave key compressed", enclave(compressed)},
		{"an enclave key at infinity", enclave(infinity)},
		{"an enclave key of another curve name", "ecdsa-sha2-nistp256 " + base64.StdEncoding.EncodeToString(field(field(field(nil, []byte("ecdsa-sha2-nistp256")), []byte("nistp384")), point))},
		{"a private key", "-----BEGIN OPENSSH " + "PRIVATE KEY-----"},
	}
}

func oracle(line string) string {
	brick, _ := fake.Composed(func() []string { return []string{"machines"} })
	ctx := confirmation.Given(context.Background())
	raw, err := json.Marshal(contract.PairInput{Name: "phone", Key: line})
	if err != nil {
		return err.Error()
	}
	for _, handler := range brick.Calls {
		if handler.Meta().Name != "devices.pair" {
			continue
		}
		out, err := handler.Invoke(ctx, raw, nil)
		var known *failure.Error
		switch {
		case errors.As(err, &known):
			return string(known.Mode.Code)
		case err != nil:
			return err.Error()
		}
		return out.(contract.Row).Fingerprint
	}
	return "no devices.pair"
}

func main() {
	if said, err := os.ReadFile(marker); err != nil || !strings.Contains(string(said), "throwaway guest") {
		fmt.Fprintln(os.Stderr, "refused: the real ssh-keygen runs for a proof on a marked throwaway guest alone")
		os.Exit(2)
	}
	dir, err := os.MkdirTemp("", "device-fingerprint-")
	if err != nil {
		panic(err)
	}
	defer os.RemoveAll(dir)
	var lines []answered
	kinds := [][3]string{{"ed25519", "", "ssh-keygen -t ed25519"}, {"ecdsa", "256", "ssh-keygen -t ecdsa -b 256"}, {"ecdsa", "384", "ssh-keygen -t ecdsa -b 384, refused"}, {"rsa", "2048", "ssh-keygen -t rsa, refused"}}
	var ed, ec string
	for _, kind := range kinds {
		count := 8
		if kind[1] == "384" || kind[1] == "2048" {
			count = 2
		}
		for n := range count {
			line, fingerprint, err := made(dir, kind[0], kind[1], n)
			if err != nil {
				panic(err)
			}
			if kind[0] == "ed25519" {
				ed = line
			}
			if kind[1] == "256" {
				ec = line
			}
			lines = append(lines, answered{Why: kind[2], Line: line, SSH: fingerprint})
		}
	}
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		panic(err)
	}
	lines = append(lines, answered{Why: "an enclave key as the fake writes it, with no comment", Line: fake.Line(&key.PublicKey)})
	for n, one := range hostile(ed, ec) {
		lines = append(lines, answered{Why: one[0], Line: one[1], SSH: printed(dir, one[1], n)})
	}
	for at := range lines {
		if lines[at].SSH == "" && strings.HasPrefix(lines[at].Why, "an enclave key as") {
			lines[at].SSH = printed(dir, lines[at].Line, 1000+at)
		}
		lines[at].Oracle = oracle(lines[at].Line)
	}
	encoder := json.NewEncoder(os.Stdout)
	encoder.SetIndent("", "  ")
	encoder.SetEscapeHTML(false)
	if err := encoder.Encode(lines); err != nil {
		panic(err)
	}
}
