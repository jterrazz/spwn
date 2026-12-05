import AppKit
import ServiceManagement

public enum Login {
    // invariant: the app's own login item, `SMAppService.mainApp`, said as the process's `login.rs` reads it; a process
    // invariant: that is no app bundle has none (3).
    static func status() -> Int32 {
        guard Notices.bundled() else { return 3 }
        return said(SMAppService.mainApp.status)
    }

    // invariant: 0 enabled, 1 not registered, 2 held for approval, 3 none; macOS says an app it never registered, or
    // invariant: one turned off, not found, and that one is the owner's to turn on, so it reads not registered.
    public static func said(_ status: SMAppService.Status) -> Int32 {
        switch status {
        case .enabled: return 0
        case .notRegistered, .notFound: return 1
        case .requiresApproval: return 2
        @unknown default: return 3
        }
    }

    // invariant: the one place the app registers itself to open at login, or unregisters, at the owner's press; a
    // invariant: refusal is said in macOS's words.
    static func switched(_ on: Bool) -> String? {
        do {
            if on {
                try SMAppService.mainApp.register()
            } else {
                try SMAppService.mainApp.unregister()
            }
            return nil
        } catch let error as NSError {
            return "\(error.domain) \(error.code): \(error.localizedDescription)"
        }
    }

    // invariant: a launch macOS made at login is told by the event that opened the app: an open-application event whose
    // invariant: data says `keyAELaunchedAsLogInItem`; any other event, or none, is a launch by hand.
    public static func atLogin(_ event: NSAppleEventDescriptor?) -> Bool {
        guard let event, event.eventID == kAEOpenApplication else { return false }
        return event.paramDescriptor(forKeyword: keyAEPropData)?.enumCodeValue == keyAELaunchedAsLogInItem
    }

    // value: the event that opened the app, read while the app finishes launching.
    static func launched() -> Bool {
        atLogin(NSAppleEventManager.shared().currentAppleEvent)
    }
}

@_cdecl("spwn_login_status")
public func spwnLoginStatus() -> Int32 {
    Login.status()
}

@_cdecl("spwn_login_switch")
public func spwnLoginSwitch(_ on: Bool) -> UnsafeMutablePointer<CChar>? {
    guard let refused = Login.switched(on) else { return nil }
    return strdup(refused)
}

@_cdecl("spwn_login_launched")
public func spwnLoginLaunched() -> Bool {
    Login.launched()
}

@_cdecl("spwn_login_free")
public func spwnLoginFree(_ text: UnsafeMutablePointer<CChar>?) {
    free(text)
}
