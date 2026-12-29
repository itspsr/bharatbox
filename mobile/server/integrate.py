"""Compose an opt-in Android server edition in a fresh Flutter runner.

Homedroid 2.1.1 (GPL-3.0) remains a separate Kotlin package. Do not edit a
user's existing installation or package the upstream APK as an installer.
"""
import hashlib
import json
import re
import shutil
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from zipfile import ZipFile

SOURCE = "5b86a4457c891c0bbd79b52dc6bb7d5cab4c75f9"
ARM = "57f3bc99d0116e2e413d247fd9c0fd76af5da46510191244a3bec22a9d7f5a2d"
root = Path(__file__).resolve().parents[1]
up = Path(sys.argv[1]).resolve()
src = up / "app/src/main"
app = root / "android/app"
out = app / "src/main"
android = "{http://schemas.android.com/apk/res/android}"
ET.register_namespace("android", android[1:-1])
ET.register_namespace("tools", "http://schemas.android.com/tools")

def change(path, before, after):
    s = path.read_text()
    if s.count(before) != 1:
        raise ValueError(f"Unexpected source in {path.name}: {before}")
    path.write_text(s.replace(before, after))

def native(apk):
    abi = "arm64-v8a" if "arm64-v8a" in apk.name else "x86_64"
    if abi == "arm64-v8a" and hashlib.sha256(apk.read_bytes()).hexdigest() != ARM:
        raise ValueError("ARM APK differs from the reviewed 2.1.1 build")
    libs = out / "jniLibs" / abi
    libs.mkdir(parents=True, exist_ok=True)
    with ZipFile(apk) as z:
        if z.read("assets/apps.json") != (src / "assets/apps.json").read_bytes():
            raise ValueError("Module catalog differs from source")
        for name in z.namelist():
            if re.fullmatch(f"lib/{abi}/lib[a-zA-Z0-9_-]+[.]so", name):
                (libs / Path(name).name).write_bytes(z.read(name))
    for service in ("caddy","sshd","proot","ffmpeg","tailscaled","cloudflared"):
        if not (libs / f"lib{service}.so").is_file():
            raise ValueError(f"Missing {service} for {abi}")

for apk in sys.argv[2:]:
    native(Path(apk))
shutil.copytree(src / "assets", out / "assets", dirs_exist_ok=True)
legal = out / "assets/server-notices"
legal.mkdir(exist_ok=True)
for name in ("LICENSE", "THIRD_PARTY.md"):
    shutil.copyfile(up / name, legal / name)
shutil.copyfile(root / "server/NOTICE.md", legal / "NOTICE.md")
shutil.copyfile(root.parent / "LICENSE", legal / "BharatBox-LICENSE")
for res in (src / "res").iterdir():
    if not res.is_dir() or res.name.startswith("mipmap"):
        continue
    for f in res.rglob("*"):
        if not f.is_file():
            continue
        dest = out / "res" / f.relative_to(src / "res")
        dest.parent.mkdir(parents=True, exist_ok=True)
        if res.name.startswith("values"):
            dest = dest.with_name("server_" + f.name)
        if dest.exists():
            raise ValueError(f"Resource conflict: {dest}")
        shutil.copyfile(f,dest)

# Keep the Flutter activity as sole launcher. Server screens are private.
manifest = out / "AndroidManifest.xml"
tree = ET.parse(manifest)
target = tree.getroot()
application = target.find("application")
upstream = ET.parse(src / "AndroidManifest.xml").getroot()
for element in upstream:
    if element.tag == "application":
        continue
    name = element.get(android+"name")
    if name in ("android.permission.REQUEST_INSTALL_PACKAGES",
                "android.permission.UPDATE_PACKAGES_WITHOUT_USER_ACTION"):
        continue
    if element.tag == "queries":
        target.find("queries").extend(list(element))
    elif not any(x.get(android+"name")==name for x in target.findall(element.tag)):
        target.insert(0,element)
application.set(android+"label","BharatBox Server")
application.set(android+"supportsRtl","true")
application.set(android+"networkSecurityConfig","@xml/server_network")
(out / "res/xml/server_network.xml").write_text("""<network-security-config>
  <base-config cleartextTrafficPermitted="false"/>
  <domain-config cleartextTrafficPermitted="true">
    <domain>localhost</domain><domain>127.0.0.1</domain><domain>127.0.0.2</domain>
  </domain-config>
</network-security-config>""")
application.set(android+"requestLegacyExternalStorage","true")
for item in upstream.find("application"):
    for attr in ("name","targetActivity","parentActivityName"):
        value = item.get(android+attr,"")
        if value.startswith("."):
            item.set(android+attr,"dev.homedroid"+value)
    if item.tag=="activity" and android+"theme" not in item.attrib:
        item.set(android+"theme","@style/AppTheme")
    if item.get(android+"name")=="dev.homedroid.MainActivity":
        item.set(android+"exported","false")
        item.remove(item.find("intent-filter"))
    application.append(item)
tree.write(manifest,encoding="utf-8",xml_declaration=True)

# Compile upstream source with the host resource namespace.
kotlin = out / "kotlin/dev/homedroid"
shutil.copytree(src / "java/dev/homedroid", kotlin)
for file in kotlin.rglob("*.kt"):
    data = file.read_text().replace("dev.homedroid.R.", "com.itspsr.bharatbox.R.")
    if re.search(r"(?<!\.)\bR\.",data) and not re.search(r"(?m)^import .* as R$", data):
        data = re.sub(r"(?m)^(package [\w.]+)$",r"\1\nimport com.itspsr.bharatbox.R",data,count=1)
    file.write_text(data)
for key in ("autostart","ssh","web"):
    change(kotlin/"Config.kt",f'getBoolean("{key}", true)',f'getBoolean("{key}", false)')
# Upstream APKs do not have our package or signer. No unattended APK installation.
change(kotlin/"Updater.kt",'private const val REPO = "sudiptacmd/homedroid"',
       'private const val REPO = "itspsr/bharatbox"')
change(kotlin/"Updater.kt","fun needsInstallAccess(ctx: Context) = !ctx.packageManager.canRequestPackageInstalls()",
       "fun needsInstallAccess(ctx: Context) = false")
change(kotlin/"SettingsActivity.kt",
       "if (UpdaterCore.silentSupported(Build.VERSION.SDK_INT)) { about.item(appSilent.view); about.item(appAuto.view) }",
       "// Only module updates can be automated in this build.")
change(kotlin/"SettingsActivity.kt",'getString(R.string.settings_updates), getString(R.string.settings_updates_body), Trailing.External) { DashboardActivity.open(this, "settings") }',
       '"BharatBox releases", "Manual installation only", Trailing.External) { startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse("https://github.com/itspsr/bharatbox/releases"))) }')
change(kotlin/"MainActivity.kt","page.addView(buildHero())",'''page.addView(android.widget.Button(this).apply {
            text = "BharatBox · Return to cloud"
            setOnClickListener { finish() }
        })
        page.addView(buildHero())''')
activity = out / "kotlin/com/itspsr/bharatbox/MainActivity.kt"
change(activity,"        Downloads(contentResolver",'''        io.flutter.plugin.common.MethodChannel(flutterEngine.dartExecutor.binaryMessenger,
            "bharatbox/native-server").setMethodCallHandler { call, result ->
            if (call.method == "overview") {
                startActivity(android.content.Intent(this, dev.homedroid.MainActivity::class.java))
                result.success(true)
            } else result.notImplemented()
        }
        Downloads(contentResolver''')
build = app / "build.gradle.kts"
data = build.read_text()
data,count = re.subn(r'minSdk\s*=\s*flutter.minSdkVersion','minSdk = 26',data)
if count != 1:
    raise ValueError("Unexpected Flutter minimum SDK")
build.write_text(data + '''
android {
    defaultConfig {
        applicationId = "com.itspsr.bharatbox.server"
        testInstrumentationRunner = "com.itspsr.bharatbox.ServerTest"
    }
    packaging {
        jniLibs {
            useLegacyPackaging = true
            keepDebugSymbols += "**/*.so"
        }
    }
}
''')
tests=app / "src/androidTest/java/com/itspsr/bharatbox"
tests.mkdir(parents=True,exist_ok=True)
shutil.copyfile(root/"server/ServerTest.java", tests/"ServerTest.java")
print("Native server ready:",len(list(kotlin.rglob("*.kt"))),"Kotlin sources,",
      len(json.loads((out/"assets/apps.json").read_text())),"catalog modules")
