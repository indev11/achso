"""Writes landing/altstore.json, the source AltStore reads to install and update the iPhone app, from the newest release.
Run by the Pages workflow:  gh release view --json tagName,publishedAt,assets | python tools/altstore.py"""
import json, os, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REPO = os.environ.get("GITHUB_REPOSITORY", "indev11/achso")
owner, name = REPO.split("/")
SITE = f"https://{owner}.github.io/{name}"

release = json.load(sys.stdin)
ipa = next((a for a in release["assets"] if a["name"].endswith(".ipa")), None)
if not ipa:
    sys.exit("the newest release has no .ipa; AltStore source not written")
version = release["tagName"].lstrip("v")
entry = {"version": version, "date": release["publishedAt"], "size": ipa["size"], "downloadURL": ipa["url"], "minOSVersion": "16.0",
         "localizedDescription": "See the changelog in Settings, App, What's new."}
source = {
    "name": "Achso", "identifier": "io.github.indev11.achso.source",
    "apps": [{
        "name": "Achso", "bundleIdentifier": "io.github.indev11.achso", "developerName": owner,
        "subtitle": "German that clicks", "iconURL": f"{SITE}/app/icon-512.png", "tintColor": "#2ba4ee",
        "localizedDescription": "Learn German from A1 to C1: course, flashcards, reader and audio. Works offline.",
        "versions": [entry], "appPermissions": {"entitlements": [], "privacy": {}},
        # older AltStore versions read these instead of "versions"
        "version": version, "versionDate": release["publishedAt"], "size": ipa["size"], "downloadURL": ipa["url"],
    }],
    "news": [],
}
(ROOT / "landing" / "altstore.json").write_text(json.dumps(source, indent=2) + "\n", encoding="utf-8", newline="\n")
print("altstore.json for", version)
