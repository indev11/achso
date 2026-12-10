"""Finishes the generated Capacitor projects (android/, ios/ are created in CI and never committed): our icon, version, and the camera and microphone permissions and the achso:// link.
usage, after `npx cap add android|ios` and `npx tauri icon tools/art/icon-1024.png -o build-icons`:  python tools/mobile.py android|ios"""
import json, plistlib, re, shutil, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VERSION = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
major, minor, patch = (int(x) for x in VERSION.split("."))
BUILD = major * 10000 + minor * 100 + patch


def android():
    res = ROOT / "android" / "app" / "src" / "main" / "res"
    for folder in (ROOT / "build-icons" / "android").iterdir():
        shutil.copytree(folder, res / folder.name, dirs_exist_ok=True)
    colour = res / "values" / "ic_launcher_background.xml"                # the icon sits on black, not on tauri's white
    colour.write_text(colour.read_text(encoding="utf-8").replace("#FFFFFF", "#000000").replace("#fff<", "#000<"), encoding="utf-8")
    gradle = ROOT / "android" / "app" / "build.gradle"
    s = gradle.read_text(encoding="utf-8")
    s, a = re.subn(r"versionCode \d+", f"versionCode {BUILD}", s)
    s, b = re.subn(r'versionName "[^"]*"', f'versionName "{VERSION}"', s)
    assert a == 1 and b == 1, "could not set the version in build.gradle"
    gradle.write_text(s, encoding="utf-8")
    manifest = ROOT / "android" / "app" / "src" / "main" / "AndroidManifest.xml"    # camera: only to scan the sync code; microphone: only to say a word
    s = manifest.read_text(encoding="utf-8")
    if "android.permission.CAMERA" not in s:
        s, c = re.subn(r"</manifest>", '    <uses-permission android:name="android.permission.CAMERA" />\n'
                       '    <uses-permission android:name="android.permission.RECORD_AUDIO" />\n'
                       '    <uses-feature android:name="android.hardware.camera" android:required="false" />\n'
                       '    <uses-feature android:name="android.hardware.microphone" android:required="false" />\n</manifest>', s)
        assert c == 1, "could not add the camera and microphone permissions"
        manifest.write_text(s, encoding="utf-8")
    if 'android:scheme="achso"' not in s:                                 # achso://pair/... opens the app
        link = (
                       '    <intent-filter>\n'
                       '                <action android:name="android.intent.action.VIEW" />\n'
                       '                <category android:name="android.intent.category.DEFAULT" />\n'
                       '                <category android:name="android.intent.category.BROWSABLE" />\n'
                       '                <data android:scheme="achso" />\n'
                       '            </intent-filter>\n'
                       '        </activity>')
        s, d = re.subn(r"</activity>", link, s)
        assert d == 1, "could not add the achso:// link"
        manifest.write_text(s, encoding="utf-8")


def ios():
    icons = ROOT / "ios" / "App" / "App" / "Assets.xcassets" / "AppIcon.appiconset"
    images = [p for p in icons.glob("*.png")]
    assert len(images) == 1, f"expected one app icon, found {images}"
    shutil.copy(ROOT / "tools" / "art" / "icon-ios-1024.png", images[0])      # square and opaque: iOS rounds it itself
    project = ROOT / "ios" / "App" / "App.xcodeproj" / "project.pbxproj"
    s = project.read_text(encoding="utf-8")
    s, a = re.subn(r"MARKETING_VERSION = [^;]+;", f"MARKETING_VERSION = {VERSION};", s)
    s, b = re.subn(r"CURRENT_PROJECT_VERSION = [^;]+;", f"CURRENT_PROJECT_VERSION = {BUILD};", s)
    assert a and b, "could not set the version in the Xcode project"
    project.write_text(s, encoding="utf-8")
    plist = ROOT / "ios" / "App" / "App" / "Info.plist"
    info = plistlib.loads(plist.read_bytes())
    info["NSCameraUsageDescription"] = "Achso uses the camera only to scan the sync code shown by your other device."
    info["NSMicrophoneUsageDescription"] = "Achso uses the microphone only when you tap Say it, to play your voice back to you. Nothing is saved or sent."
    info["CFBundleURLTypes"] = [{"CFBundleURLName": "io.github.indev11.achso", "CFBundleURLSchemes": ["achso"]}]
    plist.write_bytes(plistlib.dumps(info))


{"android": android, "ios": ios}[sys.argv[1]]()
print("done", sys.argv[1], VERSION, BUILD)
