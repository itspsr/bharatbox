"""Generate disposable platform runners with the native biometric configuration."""
import plistlib
import shutil
import subprocess
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parent
with tempfile.TemporaryDirectory() as tmp:
    project = Path(tmp) / "bharatbox"
    subprocess.run(["flutter", "create", "--platforms=android,ios", "--no-pub",
                    "--org", "com.itspsr", str(project)], check=True)
    android = project / "android/app/src/main"
    activity = next(android.rglob("MainActivity.kt"))
    activity.write_text(activity.read_text().replace("FlutterActivity", "FlutterFragmentActivity"))
    manifest = android / "AndroidManifest.xml"
    manifest.write_text(manifest.read_text().replace("<application", """
    <uses-permission android:name="android.permission.INTERNET"/>
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE"/>
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>
    <uses-permission android:name="android.permission.CAMERA"/>
    <uses-feature android:name="android.hardware.camera" android:required="false"/>
    <uses-permission android:name="android.permission.USE_BIOMETRIC"/>
    <application android:allowBackup="false" """, 1).replace('android:label="bharatbox"', 'android:label="BharatBox"'))
    for styles in android.glob("res/values*/styles.xml"):
        theme = "Theme.AppCompat.DayNight.NoActionBar"
        styles.write_text(styles.read_text()
                          .replace("@android:style/Theme.Light.NoTitleBar", theme)
                          .replace("@android:style/Theme.Black.NoTitleBar", theme))
    plist = project / "ios/Runner/Info.plist"
    data = plistlib.loads(plist.read_bytes())
    data["NSCameraUsageDescription"] = "Scan the server address shown in BharatBox."
    data.update(NSFaceIDUsageDescription="Unlock your BharatBox session.",
                NSPhotoLibraryUsageDescription="Choose photos to back up to your own server.",
                CFBundleDisplayName="BharatBox")
    plist.write_bytes(plistlib.dumps(data))
    for platform in ("android", "ios"):
        if not (root / platform).exists():
            shutil.copytree(project / platform, root / platform)

# Keep the generated runner and existing runner icons in sync.
icons = list((root / "android/app/src/main/res").glob("mipmap-*/ic_launcher.png"))
if not icons:
    raise RuntimeError("Android launcher icons not found")
for icon in icons:
    shutil.copyfile(root / "assets/brand.png", icon)

# file_picker 10.3.3 targets Java 11 but leaves Kotlin at JVM 1.8.
gradle = root / "android/build.gradle.kts"
alignment = 'apply(from = "picker-jvm.gradle")'
(root / "android/picker-jvm.gradle").write_text("""
project(':file_picker') {
    tasks.configureEach { task ->
        if (task.name.startsWith('compile') && task.name.endsWith('Kotlin') &&
                task.hasProperty('compilerOptions')) {
            def target = task.compilerOptions.jvmTarget
            target.set(target.get().getClass().valueOf('JVM_11'))
        }
    }
}
""")
if alignment not in gradle.read_text():
    with gradle.open('a') as config:
        config.write(f'\n{alignment}\n')

activity = next((root / "android/app/src/main").rglob("MainActivity.kt"))
shutil.copyfile(root / "Downloads.kt", activity.with_name("Downloads.kt"))
if "Downloads(contentResolver" not in activity.read_text():
    if activity.read_text().split("FlutterFragmentActivity")[-1].strip() not in ("()", "() {}", "(){ }", "() {\n}"):
        raise RuntimeError("Custom Android activity detected. Register Downloads manually.")
    activity.write_text("""package com.itspsr.bharatbox

import io.flutter.embedding.android.FlutterFragmentActivity
import io.flutter.embedding.engine.FlutterEngine

class MainActivity : FlutterFragmentActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        Downloads(contentResolver, flutterEngine.dartExecutor.binaryMessenger)
    }
}
""")

shutil.copyfile(root / "FolderWorker.kt", activity.with_name("FolderWorker.kt"))
java_source = root / "android/app/src/main/java/com/itspsr/bharatbox"
java_source.mkdir(parents=True, exist_ok=True)
shutil.copyfile(root / "BackupPolicy.java", java_source / "BackupPolicy.java")
app_build = root / "android/app/build.gradle.kts"
if "work-runtime-ktx" not in app_build.read_text():
    with app_build.open("a") as f:
        f.write('\ndependencies { implementation("androidx.work:work-runtime-ktx:2.10.1") }\n')
if "FolderPicker" not in activity.read_text():
    source = activity.read_text().replace("    override fun configureFlutterEngine", """
    private val picker = FolderPicker(this)
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: android.content.Intent?) {
        if (requestCode == 7821) {
            picker.selected(if (resultCode == RESULT_OK) data?.data else null)
            return
        }
        super.onActivityResult(requestCode, resultCode, data)
    }
    override fun configureFlutterEngine""").replace("        Downloads(contentResolver", """
        picker.register(io.flutter.plugin.common.MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "bharatbox/folder"))
        Downloads(contentResolver""")
    activity.write_text(source)

shutil.copyfile(root / "PocketDevice.kt", activity.with_name("PocketDevice.kt"))
if "PocketDevice(this," not in activity.read_text():
    activity.write_text(activity.read_text().replace("        Downloads(contentResolver", """
        PocketDevice(this, flutterEngine.dartExecutor.binaryMessenger)
        Downloads(contentResolver"""))

manifest = root / "android/app/src/main/AndroidManifest.xml"
if ".PocketService" not in manifest.read_text():
    manifest.write_text(manifest.read_text().replace("<application", """
    <uses-permission android:name="android.permission.WAKE_LOCK"/>
    <uses-permission android:name="android.permission.CAMERA"/>
    <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED"/>
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE"/>
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_DATA_SYNC"/>
    <application""", 1).replace("</application>", """
        <receiver android:name=".BootReceiver" android:exported="true">
            <intent-filter><action android:name="android.intent.action.BOOT_COMPLETED"/></intent-filter>
        </receiver>
        <service android:name=".PocketService" android:exported="false"
            android:foregroundServiceType="dataSync" android:stopWithTask="true"/>
    </application>""", 1))
