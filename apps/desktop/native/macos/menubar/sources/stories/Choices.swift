import Foundation
import MenuBar

func choices() -> Int {
    // Given - the settings window and the menu share a fresh preferences domain
    let domain = "spwn.menubar-stories.\(UUID().uuidString)"
    guard let kept = UserDefaults(suiteName: domain) else {
        print("FAIL chosen: no preferences domain")
        return 1
    }
    defer { kept.removePersistentDomain(forName: domain) }
    let names = ["menu-bar", "act-ended", "need"]
    let cases = [
        (Chosen.icon, [false, true, true]),
        ("act-ended", [true, false, true]),
        ("need", [true, true, false]),
    ]
    let writer = Chosen(kept: kept)
    var failed = 0
    for (name, expected) in cases {
        // When - the owner turns off one switch, reads the settings again and turns it back on
        let first = names.map(writer.on)
        writer.choose(name, false)
        let off = names.map(Chosen(kept: kept).on)
        writer.choose(name, true)
        let back = names.map(Chosen(kept: kept).on)

        // Then - only that preference changes and restoring it leaves no saved override
        let empty = kept.persistentDomain(forName: domain)?.isEmpty ?? true
        if first == [true, true, true] && off == expected && back == first && empty {
            print("ok chosen \(name)")
        } else {
            print("FAIL chosen \(name): \(first) then \(off) then \(back), empty domain \(empty)")
            failed += 1
        }
    }
    return failed
}
