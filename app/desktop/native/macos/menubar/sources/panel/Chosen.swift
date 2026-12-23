import Foundation

// value: what the owner turned off in the window's Settings, by name: the icon in the menu bar, and each kind of notice.
// value: Only an off is written, so a name nothing was chosen for is on.
public struct Chosen {
    public static let icon = "menu-bar"

    let kept: UserDefaults

    public init(kept: UserDefaults = .standard) {
        self.kept = kept
    }

    static func key(_ name: String) -> String {
        "off.\(name)"
    }

    public func on(_ name: String) -> Bool {
        !kept.bool(forKey: Self.key(name))
    }

    public func choose(_ name: String, _ on: Bool) {
        if on {
            kept.removeObject(forKey: Self.key(name))
        } else {
            kept.set(true, forKey: Self.key(name))
        }
    }
}

@_cdecl("spwn_chosen_on")
public func spwnChosenOn(_ name: UnsafePointer<CChar>) -> Bool {
    Chosen().on(String(cString: name))
}

// invariant: the one place a choice is written, at the owner's press; the icon comes or goes at once.
@_cdecl("spwn_chosen_choose")
public func spwnChosenChoose(_ name: UnsafePointer<CChar>, _ on: Bool) {
    let name = String(cString: name)
    Chosen().choose(name, on)
    guard name == Chosen.icon else { return }
    DispatchQueue.main.async {
        MainActor.assumeIsolated { Host.shared?.shows(on) }
    }
}
