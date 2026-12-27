"""Installs an old version on an emulator and checks that it updates itself, by hand and quietly. Runs after a release."""
import os, re, subprocess, sys, time, urllib.request, json

OLD = sys.argv[1]
APP = "io.github.misterpicklestudios.cleverhour"
WANTED = os.environ["APP_VERSION"]
SDK = os.environ["ANDROID_HOME"]
IMAGE = "system-images;android-34;google_apis;x86_64"
AVDS = os.path.abspath("avd")
os.makedirs(AVDS, exist_ok=True)
os.environ["ANDROID_AVD_HOME"] = AVDS
tool = lambda name: f"{SDK}/cmdline-tools/latest/bin/{name}"
os.makedirs("shots", exist_ok=True)

def run(*args, **kw):
    try:
        return subprocess.run(args, capture_output=True, text=True, timeout=60, **kw).stdout
    except subprocess.TimeoutExpired:
        return ""
def adb(*args):
    return run(f"{SDK}/platform-tools/adb", *args)
def shell(command):
    return adb("shell", command)
def fail(text):
    shot("failed")
    log = adb("logcat", "-d", "-s", "Capacitor", "Capacitor/Console", "PackageInstaller", "PackageInstallerSession", "PackageManager", "AndroidRuntime")
    message = f"{text}. Installed: {version()}. On screen: {texts()[:40]}. Log: {log[-2500:]}"
    print("::error::" + message.replace("%", "%25").replace("\n", "%0A"))
    sys.exit(1)
def shot(name):
    print("shot", name, flush=True)
    with open(f"shots/{name}.png", "wb") as f:
        f.write(subprocess.run([f"{SDK}/platform-tools/adb", "exec-out", "screencap", "-p"], capture_output=True, timeout=60).stdout)
def version():
    found = re.search(r"versionName=(\S+)", shell(f"dumpsys package {APP}"))
    return found and found[1]
def nodes():
    shell("uiautomator dump /sdcard/ui.xml")
    xml = shell("cat /sdcard/ui.xml")
    return [(m[1] or m[2], [int(n) for n in re.findall(r"\d+", m[3])]) for m in re.finditer(r'<node[^>]*? text="([^"]*)"[^>]*?content-desc="([^"]*)"[^>]*?bounds="([^"]*)"', xml)]
def texts():
    return [t for t, _ in nodes() if t]
def find(pattern, seconds):
    end = time.time() + seconds
    while time.time() < end:
        for text, box in nodes():
            if re.search(pattern, text):
                return text, box
        time.sleep(2)
def tap(pattern, seconds=60):
    hit = find(pattern, seconds)
    if not hit:
        fail(f"'{pattern}' did not appear")
    x1, y1, x2, y2 = hit[1]
    shell(f"input tap {(x1 + x2) // 2} {(y1 + y2) // 2}")
def wait_for_update(seconds):
    end = time.time() + seconds
    while time.time() < end:
        if version() == WANTED:
            return True
        time.sleep(2)
def start_old():
    adb("uninstall", APP)
    for _ in range(5):
        print(adb("install", OLD).strip(), version())
        if version():
            break
        time.sleep(10)
    # The switch "Allow from this source" that a player turns on at the first update.
    shell(f"appops set {APP} REQUEST_INSTALL_PACKAGES allow")
    shell(f"am start -n {APP}/.MainActivity")

# The website can lag a little behind the release.
for _ in range(40):
    latest = json.load(urllib.request.urlopen(f"https://misterpicklestudios.github.io/cleverhour/version.json?{time.time()}"))
    if latest["version"] == WANTED:
        break
    time.sleep(10)
else:
    sys.exit(f"::error::The website still offers {latest['version']}")

subprocess.run([tool("sdkmanager"), "--install", IMAGE, "emulator", "platform-tools"], input="y\n" * 20, text=True, stdout=subprocess.DEVNULL, check=True)
subprocess.run([tool("avdmanager"), "create", "avd", "--force", "-n", "test", "-k", IMAGE, "-d", "pixel_4"], input="no\n", text=True, check=True)
emulator = subprocess.Popen([f"{SDK}/emulator/emulator", "-avd", "test", "-no-window", "-no-audio", "-no-boot-anim", "-no-snapshot", "-gpu", "swiftshader_indirect"], stdout=open("emulator.log", "w"), stderr=subprocess.STDOUT)
try:
    for _ in range(200):
        if emulator.poll() is not None:
            break
        if shell("getprop sys.boot_completed").strip() == "1":
            break
        time.sleep(2)
    else:
        fail("The emulator did not start: " + open("emulator.log").read()[-1500:])
    time.sleep(10)
    shell("input keyevent 82")

    start_old()
    if version() != "0.0.1":
        fail("The old version is not installed")
    if not find(r"is ready\. Install it now", 150):
        fail("The app did not offer the update")
    shot("1-offer")
    tap(r"is ready\. Install it now")
    if not find(r"(?i)^(update|install)$", 60):
        fail("Android did not ask to confirm")
    shot("2-confirm")
    tap(r"(?i)^(update|install)$")
    if not wait_for_update(90):
        fail("Updating by hand did not work")
    shot("3-installed")
    print("PASS update by hand")

    start_old()
    if not find(r"is ready\. Install it now", 150):
        fail("The app did not offer the update the second time")
    shell("input keyevent KEYCODE_HOME")
    if not wait_for_update(90):
        fail("The quiet update did not happen")
    shell(f"am start -n {APP}/.MainActivity")
    if not find(r"Daily|daily set|Clever Hour", 60):
        fail("The new version does not open")
    shot("4-quiet")
    print("PASS quiet update")
    print(f"::notice::An old version updated itself to {WANTED}, by hand and quietly")
finally:
    emulator.kill()
