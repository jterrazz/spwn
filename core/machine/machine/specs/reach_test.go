package specs_test

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/binary"
	"encoding/pem"
	"errors"
	"slices"
	"strings"
	"testing"

	system "spwn.sh/core/engine/system/contract"
	systemfake "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/kernel/record"
	guests "spwn.sh/core/machine/hypervisor/contract"
	hypervisorfake "spwn.sh/core/machine/hypervisor/specs/fake"
	"spwn.sh/core/machine/machine"
	"spwn.sh/core/machine/machine/internal/application/gateway"
	"spwn.sh/core/machine/machine/internal/domain"
	"spwn.sh/core/machine/machine/internal/infrastructure/own"
)

// value: the folder of data of the proofs, held in memory, which notes each folder it was asked to close.
type data struct {
	*systemfake.Files
	closed []string
}

func (d *data) Private(ctx context.Context, folder string) error {
	d.closed = append(d.closed, folder)
	return d.Files.Private(ctx, folder)
}

// value: this Mac's key for its machines over a folder of data of the proofs.
func keyIn() (*own.Key, *data) {
	folder := &data{Files: systemfake.NewFiles()}
	return &own.Key{Open: func(context.Context) (system.Files, error) { return folder, nil }}, folder
}

// value: the P-256 key a line of `authorized_keys` names, read field by field as ssh writes it.
func keyOf(t *testing.T, line string) *ecdsa.PublicKey {
	t.Helper()
	kind, encoded, found := strings.Cut(line, " ")
	blob, err := base64.StdEncoding.DecodeString(encoded)
	if !found || kind != "ecdsa-sha2-nistp256" || err != nil {
		t.Fatalf("the line is no P-256 key of authorized_keys: %v", err)
	}
	fields := split(blob)
	if len(fields) != 3 || string(fields[0]) != kind || string(fields[1]) != "nistp256" {
		t.Fatalf("the line's key has %d fields; want its type, its curve and its point", len(fields))
	}
	public, err := ecdsa.ParseUncompressedPublicKey(elliptic.P256(), fields[2])
	if err != nil {
		t.Fatal(err)
	}
	return public
}

// value: the fields of a key as ssh writes it, each behind its length; none when one is cut short or bytes are left.
func split(blob []byte) [][]byte {
	var fields [][]byte
	for len(blob) >= 4 {
		size := binary.BigEndian.Uint32(blob)
		if int(size) > len(blob)-4 {
			return nil
		}
		fields, blob = append(fields, blob[4:4+size]), blob[4+size:]
	}
	if len(blob) != 0 {
		return nil
	}
	return fields
}

// invariant: this Mac's key for its machines is made once, a P-256 key in a file of the engine's folder of data that
// only the owner reads, in a folder closed to all but the owner; it is read again, never made again, and it signs as
// its public line says.
func TestThisMacsKeyForItsMachinesIsMadeOnceAndKeptPrivate(t *testing.T) {
	ctx := context.Background()
	key, folder := keyIn()
	first, err := key.Own(ctx)
	if err != nil {
		t.Fatal(err)
	}
	public := keyOf(t, first)
	held, mode, isFile, _ := folder.Holds("machines/guest-key.pem")
	block, _ := pem.Decode(held)
	if !isFile || mode != 0o600 || block == nil {
		t.Fatalf("the key's file is there %v, mode %o; want a PEM key of mode 0600", isFile, mode)
	}
	if private, err := x509.ParseECPrivateKey(block.Bytes); err != nil || !private.PublicKey.Equal(public) {
		t.Fatalf("the key's file holds another key than its line: %v", err)
	}
	if !slices.Equal(folder.closed, []string{"machines"}) {
		t.Fatalf("the folders closed are %q; want machines alone", folder.closed)
	}
	again := &own.Key{Open: key.Open}
	if second, err := again.Own(ctx); err != nil || second != first {
		t.Fatalf("a second engine reads %q, %v; want the same key, %q", second, err, first)
	}
	line, signature, err := key.Sign(ctx, []byte("hello"))
	if err != nil || line != first {
		t.Fatalf("Sign = %q, %v; want the line %q", line, err, first)
	}
	sum := sha256.Sum256([]byte("hello"))
	if !ecdsa.VerifyASN1(public, sum[:], signature) {
		t.Fatal("the signature does not verify under the key's own line")
	}
}

// invariant: a file at the key's place that holds no P-256 key is refused, and nothing is written over it.
func TestAKeyFileThatHoldsNoKeyIsRefusedAndKept(t *testing.T) {
	ctx := context.Background()
	key, folder := keyIn()
	folder.Lay("machines/guest-key.pem", []byte("not a key\n"), 0o600)
	if line, err := key.Own(ctx); err == nil {
		t.Fatalf("Own over a file of no key = %q; want refused", line)
	}
	if kept, _, _, _ := folder.Holds("machines/guest-key.pem"); string(kept) != "not a key\n" {
		t.Fatalf("the file holds %q; want it as it was", kept)
	}
}

// invariant: a key with no folder of data to keep it in signs nothing.
func TestAKeyWithNoFolderOfDataSignsNothing(t *testing.T) {
	if _, _, err := (&own.Key{}).Sign(context.Background(), []byte("hello")); err == nil {
		t.Fatal("a key with no folder signed; want refused")
	}
}

// value: the print OpenSSH's `ssh-keygen -lf` writes of the host key pinned, read on a Linux bench.
const sshPrint = "SHA256:os3JQj8ET+cPmlk6Ip3o8h9Pct7TFHgPmR11HFff6KQ"

// invariant: a host key's print is the one ssh writes of it, so a dial pinned to it is answered by that key alone.
func TestThePrintOfAPinnedHostKeyIsTheOneSshWrites(t *testing.T) {
	if got, err := own.Fingerprint(pinned); err != nil || got != sshPrint {
		t.Fatalf("Fingerprint = %q, %v; want %q", got, err, sshPrint)
	}
	for _, unpinned := range []string{"", "ssh-rsa AAAA", pinned + " root@mac", "ecdsa-sha2-nistp256 " + strings.Repeat("A", 68)} {
		if got, err := own.Fingerprint(unpinned); err == nil {
			t.Errorf("Fingerprint(%q) = %q; want refused", unpinned, got)
		}
	}
}

// value: a dial of the proofs: each address and print it was handed, and a shell that runs what it is told.
type dialing struct {
	dialed []string
	ran    [][]string
	exit   int
	err    error
}

func (d *dialing) reach(_ context.Context, address, fingerprint string) (gateway.Shell, error) {
	d.dialed = append(d.dialed, address+" "+fingerprint)
	if d.err != nil {
		return nil, d.err
	}
	return answering{d}, nil
}

type answering struct{ d *dialing }

func (s answering) Run(_ context.Context, words []string, _ []byte) (gateway.Said, error) {
	s.d.ran = append(s.d.ran, words)
	return gateway.Said{Exit: s.d.exit}, nil
}

func (answering) Close() error { return nil }

// value: a key of the proofs, answering a line or a refusal.
type lined struct {
	line string
	err  error
}

func (l lined) Own(context.Context) (string, error) { return l.line, l.err }

// invariant: this Mac's key is put in for `admin` as the one line its `authorized_keys` holds, the line handed to the
// shell as one parameter and never read as words; a line that is not one P-256 key is refused before any step.
func TestTheKeyIsPutInForAdminAsOneWordTheShellNeverReads(t *testing.T) {
	ctx := context.Background()
	key, _ := keyIn()
	line, err := key.Own(ctx)
	if err != nil {
		t.Fatal(err)
	}
	steps, err := own.Keyed{Key: key}.Install(ctx)
	if err != nil {
		t.Fatal(err)
	}
	var written []string
	for _, step := range steps {
		if step.Command.Program == "/bin/sh" {
			written = step.Command.Args
		}
	}
	if len(written) != 4 || written[0] != "-c" || written[2] != "sh" || written[3] != line || strings.Contains(written[1], line) {
		t.Errorf("the write of authorized_keys has %d words; want the line as the shell's first parameter alone", len(written))
	}
	for _, bad := range []string{"ecdsa-sha2-nistp256 AAAA'; touch /pwned; '", "ssh-ed25519 AAAA", ""} {
		if _, err := (own.Keyed{Key: lined{line: bad}}).Install(ctx); err == nil {
			t.Errorf("Install of %q answered steps; want refused", bad)
		}
	}
	if _, err := (own.Keyed{Key: lined{err: errors.New("no folder")}}).Install(ctx); err == nil {
		t.Error("Install with no key = nil; want refused")
	}
}

// invariant: the login that proves the key dials the guest's address under the print of the host key pinned, and
// only a command that answered exit 0 proves it.
func TestTheKeyLoginDialsUnderThePinAndMustAnswer(t *testing.T) {
	ctx := context.Background()
	want, _ := own.Fingerprint(pinned)
	d := &dialing{}
	if err := (own.Keyed{Key: lined{}, Reach: d.reach}).Prove(ctx, "192.168.64.5", pinned); err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(d.dialed, []string{"192.168.64.5 " + want}) || len(d.ran) != 1 {
		t.Errorf("dialed %q, ran %q; want one dial under %s and one command", d.dialed, d.ran, want)
	}
	d = &dialing{exit: 1}
	if err := (own.Keyed{Key: lined{}, Reach: d.reach}).Prove(ctx, "192.168.64.5", pinned); err == nil {
		t.Error("a login that answered exit 1 proved the key; want refused")
	}
	d = &dialing{err: errors.New("the guest answered with another host key")}
	if err := (own.Keyed{Key: lined{}, Reach: d.reach}).Prove(ctx, "192.168.64.5", pinned); err == nil {
		t.Error("a dial refused proved the key; want refused")
	}
	if err := (own.Keyed{Key: lined{}}).Prove(ctx, "192.168.64.5", pinned); err == nil {
		t.Error("no dial proved the key; want refused")
	}
}

// invariant: a machine the engine made is dialed at the address its hypervisor says it runs at, under the print of
// the host key its record pins; one with no pin answers no print, and one that does not run is dialed nowhere.
func TestAMachineIsDialedAtItsAddressUnderThePinItsRecordHolds(t *testing.T) {
	ctx := context.Background()
	technology := hypervisorfake.New(guests.Guest{Name: "base", Disk: 20}).Leases("dev", guests.Behind, "192.168.64.7")
	host := owned(technology, record.InProcess())
	d := &dialing{}
	host.Reach = d.reach
	if err := host.Create(ctx, domain.Order{Name: "dev", Image: "base"}); err != nil {
		t.Fatal(err)
	}
	if print, err := host.Pinned(ctx, "dev"); err != nil || print != "" {
		t.Fatalf("Pinned before any pin = %q, %v; want none", print, err)
	}
	if print, err := host.Pinned(ctx, "nobody"); err != nil || print != "" {
		t.Fatalf("Pinned of no machine = %q, %v; want none", print, err)
	}
	err := host.Book.Amend(ctx, "dev", func(kept own.Record, _ bool) ([]byte, error) {
		kept.HostKey = pinned
		return own.Written(kept)
	})
	if err != nil {
		t.Fatal(err)
	}
	want, _ := own.Fingerprint(pinned)
	if print, err := host.Pinned(ctx, "dev"); err != nil || print != want {
		t.Fatalf("Pinned = %q, %v; want %q", print, err, want)
	}
	if shell, err := host.Dial(ctx, "dev", want); err == nil || shell != nil || len(d.dialed) != 0 {
		t.Fatalf("Dial of a machine that does not run = %v, %v, dialed %q; want refused, nothing dialed", shell, err, d.dialed)
	}
	if err := host.Start(ctx, "dev"); err != nil {
		t.Fatal(err)
	}
	if _, err := host.Dial(ctx, "dev", want); err != nil || !slices.Equal(d.dialed, []string{"192.168.64.7 " + want}) {
		t.Fatalf("Dial = %v, dialed %q; want the lease behind the Mac under the pin", err, d.dialed)
	}
}

// invariant: a fleet the engine did not make pins nothing and dials nothing.
func TestAFleetTheEngineDidNotMakeIsNeverDialed(t *testing.T) {
	ctx := context.Background()
	reach := machine.Over(nil, nil).Guests()
	if print, err := reach.Pinned(ctx, "dev"); err != nil || print != "" {
		t.Errorf("Pinned = %q, %v; want none", print, err)
	}
	if shell, err := reach.Dial(ctx, "dev", "SHA256:"+strings.Repeat("A", 43)); err == nil || shell != nil {
		t.Errorf("Dial = %v, %v; want refused", shell, err)
	}
}
