package sqlite

import (
	"context"
	"database/sql"
	"errors"
	"strconv"

	"golang.org/x/sys/unix"

	"spwn.sh/core/engine/memory/contract"
)

// invariant: with no engine, the memory is read and never written: it is opened read-only and immutable, by its bare
// name, in the folder its reader holds by a descriptor and works in, after the same checks as the engine's opening,
// and with one connection, opened before the file is read again through the descriptor. Immutable, the database
// takes no lock and makes no companion, which holds because the reader holds the engine's lock, so no writer runs; a
// log of writes an engine ended before folding in is refused, before the opening and after it, since only the engine
// folds it in. A folder with no memory in it reads as nothing, and nothing is made there; a memory of a newer shape is
// refused. Found answers false for no memory.
func Read(ctx context.Context, folder int, chain []contract.Step) (shelf *Shelf, found bool, err error) {
	head := 0
	if len(chain) > 0 {
		head = chain[len(chain)-1].Number
	}
	var held, here unix.Stat_t
	if err := unix.Fstat(folder, &held); err != nil {
		return nil, false, contract.Unopened.Because(File, err)
	}
	if err := unix.Stat(".", &here); err != nil || of(here) != of(held) {
		return nil, false, contract.Foreign.Of(File + ": the reader does not work in the folder it holds")
	}
	for _, name := range append([]string{File}, companions...) {
		if refused := own(folder, name, true); refused != nil {
			return nil, false, refused
		}
	}
	var st unix.Stat_t
	err = unix.Fstatat(folder, File, &st, unix.AT_SYMLINK_NOFOLLOW)
	if errors.Is(err, unix.ENOENT) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, contract.Unopened.Because(File, err)
	}
	made := of(st)
	if refused := unfolded(folder); refused != nil {
		return nil, false, refused
	}
	db, err := sql.Open("sqlite", "file:"+File+"?mode=ro&immutable=1&_pragma=trusted_schema(OFF)&_pragma=query_only(1)")
	if err != nil {
		return nil, false, contract.Unopened.Because(File, err)
	}
	db.SetMaxOpenConns(1)
	db.SetMaxIdleConns(1)
	db.SetConnMaxIdleTime(0)
	db.SetConnMaxLifetime(0)
	shelf = &Shelf{db: db}
	if err := shelf.read(ctx, folder, made, head); err != nil {
		_ = db.Close()
		if errors.Is(err, errUnmade) {
			return nil, false, nil
		}
		return nil, false, err
	}
	return shelf, true, nil
}

// value: the companions that hold writes the file does not, when an engine ended before folding them in.
var logs = []string{File + "-wal", File + "-journal"}

func unfolded(folder int) error {
	for _, name := range logs {
		var st unix.Stat_t
		err := unix.Fstatat(folder, name, &st, unix.AT_SYMLINK_NOFOLLOW)
		if errors.Is(err, unix.ENOENT) {
			continue
		}
		if err != nil {
			return contract.Unopened.Because(name, err)
		}
		if st.Size > 0 {
			return contract.Closed.Of(name + ": writes an engine ended before folding in, which only the engine reads")
		}
	}
	return nil
}

// value: a memory whose file was made and never given its table, by an engine ended before: it holds nothing.
var errUnmade = errors.New("no table of rows")

func (s *Shelf) read(ctx context.Context, folder int, made identity, head int) error {
	if err := s.db.PingContext(ctx); err != nil {
		return contract.Unopened.Because(File, err)
	}
	var number, tables int
	if err := s.db.QueryRowContext(ctx, "PRAGMA user_version").Scan(&number); err != nil {
		return contract.Unopened.Because(File, err)
	}
	var st unix.Stat_t
	if err := unix.Fstatat(folder, File, &st, unix.AT_SYMLINK_NOFOLLOW); err != nil || of(st) != made {
		return contract.Foreign.Of(File + ": the file opened is not the one checked")
	}
	if number > head {
		return contract.Newer.Of(File + ": shape " + strconv.Itoa(number) + ", and this build reads " + strconv.Itoa(head))
	}
	if err := s.db.QueryRowContext(ctx, "SELECT count(*) FROM sqlite_schema WHERE name = 'row'").Scan(&tables); err != nil {
		return contract.Unopened.Because(File, err)
	}
	if tables == 0 {
		return errUnmade
	}
	for _, name := range companions {
		if refused := own(folder, name, true); refused != nil {
			return refused
		}
	}
	return unfolded(folder)
}
