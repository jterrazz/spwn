# Hold the write lock of one file, as the program that runs a machine holds the one of its `config.json`, until the input ends.
use strict;
use Fcntl;

open(my $file, '+<', $ARGV[0]) or die "$ARGV[0]: $!";
my $lock = pack('qqiss', 0, 0, 0, F_WRLCK, 0);
fcntl($file, F_SETLK, $lock) or die "$ARGV[0]: $!";
$| = 1;
print "ready\n";
<STDIN>;
