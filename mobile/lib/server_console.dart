import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/services.dart' show Clipboard, ClipboardData, MethodChannel;
import 'package:http/http.dart' as http;
import 'package:local_auth/local_auth.dart';
import 'package:material_ui/material_ui.dart';
import 'package:path_provider/path_provider.dart';

import 'camera_screen.dart';
import 'pocket.dart';

/// BharatBox's own server console.
///
/// This is an original BharatBox interface: an overview with live phone
/// vitals, a library of the services built into this app, and a settings
/// area for appearance, language, access and storage. No third-party
/// server app is installed, embedded or contacted.
class ServerConsole extends StatefulWidget {
  const ServerConsole({super.key});

  @override
  State<ServerConsole> createState() => _ServerConsoleState();
}

class _ConsoleSettings {
  String theme = 'system'; // system | light | dark | oled
  String language = 'EN'; // EN | हिन्दी | বাংলা
  int refreshSeconds = 4; // 0 = manual only
  bool activityLog = true;
  bool keepScreenOn = false;
  bool burnInProtection = true;
  bool appLock = false;
  int standbyMinutes = 0; // 0 = never auto-open Dock
  bool wallpaperColours = false;
  bool startOnBoot = false;
  List<String> phones = [];

  Map<String, Object?> toJson() => {
        'theme': theme,
        'language': language,
        'refreshSeconds': refreshSeconds,
        'activityLog': activityLog,
        'keepScreenOn': keepScreenOn,
        'burnInProtection': burnInProtection,
        'appLock': appLock,
        'standbyMinutes': standbyMinutes,
        'wallpaperColours': wallpaperColours,
        'startOnBoot': startOnBoot,
        'phones': phones,
      };

  void load(Map<String, dynamic> json) {
    if (json['theme'] is String) theme = json['theme'] as String;
    if (json['language'] is String) language = json['language'] as String;
    if (json['refreshSeconds'] is int) {
      refreshSeconds = json['refreshSeconds'] as int;
    }
    if (json['activityLog'] is bool) activityLog = json['activityLog'] as bool;
    if (json['keepScreenOn'] is bool) keepScreenOn = json['keepScreenOn'] as bool;
    if (json['burnInProtection'] is bool) {
      burnInProtection = json['burnInProtection'] as bool;
    }
    if (json['appLock'] is bool) appLock = json['appLock'] as bool;
    if (json['standbyMinutes'] is int) {
      standbyMinutes = json['standbyMinutes'] as int;
    }
    if (json['wallpaperColours'] is bool) {
      wallpaperColours = json['wallpaperColours'] as bool;
    }
    if (json['startOnBoot'] is bool) startOnBoot = json['startOnBoot'] as bool;
    if (json['phones'] is List) {
      phones = (json['phones'] as List).whereType<String>().toList();
    }
  }
}

class _Service {
  const _Service(this.icon, this.name, this.category, this.summary, this.detail);
  final IconData icon;
  final String name;
  final String category;
  final String summary;
  final String detail;
}

const _catalog = <_Service>[
  _Service(Icons.cloud_upload_outlined, 'Personal Cloud receiver', 'Backup',
      'Receive photos and files from your other phone over home Wi-Fi.',
      'Create a private QR session in Pocket Server. Files land in the Pocket inbox on the drive you selected.'),
  _Service(Icons.photo_library_outlined, 'Automatic backup', 'Backup',
      'Watch a media folder and send new photos and videos by itself.',
      'Scan the receiver QR, choose a folder, and new media is checked every 15 seconds while both phones stay open.'),
  _Service(Icons.dashboard_outlined, 'Browser dashboard', 'Access',
      'Live phone vitals and transfer progress in any browser.',
      'A private, short-lived link on trusted Wi-Fi shows battery, temperature, storage, RAM and transfer progress.'),
  _Service(Icons.folder_open_outlined, 'Browser file access', 'Access',
      'Read and upload Pocket inbox files from a browser.',
      'Anyone with the link can read the selected inbox and upload, so keep it private and use trusted Wi-Fi only.'),
  _Service(Icons.web_outlined, 'Host a local website', 'Hosting',
      'Serve one self-contained HTML page on your home network.',
      'Pick a trusted HTML file up to 4 MiB. It is served read-only for 30 minutes with no access to your inbox.'),
  _Service(Icons.inbox_outlined, 'Pocket inbox', 'Storage',
      'Everything this phone has received, ready to export.',
      'Export copies to Downloads, send a file to another phone, or delete an inbox copy. Export before uninstalling.'),
  _Service(Icons.copy_all_outlined, 'Verified second copy', 'Storage',
      'Mirror every received file to a second drive.',
      'Connect a second drive and BharatBox writes and verifies a second copy of each file it receives.'),
  _Service(Icons.nightlight_outlined, 'Background receiver', 'Backup',
      'Keep receiving with the screen off.',
      'A foreground service keeps the receiver alive for the session window. Android may still stop it to save battery.'),
];

class _ServerConsoleState extends State<ServerConsole> {
  static const _device = MethodChannel('bharatbox/pocket');
  final _settings = _ConsoleSettings();
  final _sampler = PocketVitals();
  final _search = TextEditingController();
  final List<String> _log = [];
  Timer? _timer;
  int _tab = 0;
  Map<String, dynamic>? _health;
  Map<String, String> _readings = {};
  List<Map> _drives = [];
  String? _wifi;
  bool _locked = false;
  String _updateMessage = '';
  Timer? _standby;
  int? _accent;
  ServerSocket? _forward;
  String _forwardStatus = '';
  final Map<String, String> _phoneStatus = {};

  String _t(String en, String hi, String bn) =>
      _settings.language == 'हिन्दी' ? hi : _settings.language == 'বাংলা' ? bn : en;

  @override
  void initState() {
    super.initState();
    _restore();
  }

  @override
  void dispose() {
    _timer?.cancel();
    _standby?.cancel();
    _forward?.close();
    _search.dispose();
    super.dispose();
  }

  Future<File?> _settingsFile() async {
    try {
      final dir = await getApplicationDocumentsDirectory();
      return File('${dir.path}/server-console.json');
    } catch (_) {
      return null;
    }
  }

  Future<void> _restore() async {
    try {
      final file = await _settingsFile();
      if (file != null && await file.exists()) {
        final decoded = jsonDecode(await file.readAsString());
        if (decoded is Map<String, dynamic>) _settings.load(decoded);
      }
    } catch (_) {
      // Defaults stay in place if settings cannot be read.
    }
    try {
      try {
        _accent = await _device.invokeMethod<int>('accentColor');
      } catch (_) {}
      await _loadLog();
      _note('Console opened');
      await _refresh();
      _restartTimer();
      _restartStandby();
      if (_settings.keepScreenOn) _applyKeepScreenOn(true);
    } catch (_) {
      // Defaults stay in place; the console must still open below.
    } finally {
      // The console already opened with defaults (see build); restore only
      // applies saved settings such as the app lock once they are read.
      if (mounted) {
        setState(() {
          _locked = _settings.appLock;
        });
      }
    }
    if (_locked) _unlock();
  }

  Future<void> _save() async {
    try {
      final file = await _settingsFile();
      await file?.writeAsString(jsonEncode(_settings.toJson()));
    } catch (_) {
      // A failed save must never break the console.
    }
  }

  void _restartTimer() {
    _timer?.cancel();
    if (_settings.refreshSeconds > 0) {
      _timer = Timer.periodic(
          Duration(seconds: _settings.refreshSeconds), (_) => _refresh());
    }
  }

  void _note(String event) {
    if (!_settings.activityLog) return;
    final now = DateTime.now();
    final stamp =
        '${now.hour.toString().padLeft(2, '0')}:${now.minute.toString().padLeft(2, '0')}:${now.second.toString().padLeft(2, '0')}';
    _log.insert(0, '$stamp · $event');
    if (_log.length > 30) _log.removeLast();
    _persistLog();
  }

  Future<void> _refresh() async {
    Map<String, dynamic>? health;
    List<Map> drives = _drives;
    String? wifi = _wifi;
    try {
      health = await _device.invokeMapMethod<String, dynamic>('health');
    } catch (_) {}
    try {
      drives = await _device.invokeListMethod<Map>('volumes') ?? drives;
    } catch (_) {}
    try {
      wifi = await _device.invokeMethod<String>('wifi');
    } catch (_) {}
    if (!mounted) return;
    setState(() {
      _health = health ?? _health;
      _drives = drives;
      _wifi = wifi;
      if (health != null) {
        final free = drives.isEmpty ? null : drives.first['free'];
        _readings = _sampler.sample(health,
            freeBytes: free is int ? free : null);
      }
    });
  }

  Future<void> _applyKeepScreenOn(bool on) async {
    try {
      await _device.invokeMethod<bool>('keepScreenOn', on);
    } catch (_) {}
  }

  void _restartStandby() {
    _standby?.cancel();
    _forward?.close();
    if (_settings.standbyMinutes > 0) {
      _standby = Timer(Duration(minutes: _settings.standbyMinutes), () {
        if (mounted && !_locked) _openDock();
      });
    }
  }

  Future<void> _unlock() async {
    try {
      final ok = await LocalAuthentication().authenticate(
        localizedReason: 'Unlock BharatBox Server Console',
        options: const AuthenticationOptions(biometricOnly: true),
      );
      if (mounted && ok) setState(() => _locked = false);
    } catch (_) {
      // Stay locked; the unlock button remains available.
    }
  }

  void _openDock() {
    _note('Dock opened');
    Navigator.push<void>(
      context,
      MaterialPageRoute(
        builder: (_) => _DockScreen(
          burnInProtection: _settings.burnInProtection,
          health: _health,
          wifi: _wifi,
        ),
      ),
    ).then((_) => _restartStandby());
  }

  Future<void> _checkUpdates() async {
    setState(() => _updateMessage = 'Checking GitHub releases…');
    try {
      final response = await http
          .get(Uri.parse(
              'https://api.github.com/repos/itspsr/bharatbox/releases/latest'))
          .timeout(const Duration(seconds: 15));
      final tag = response.statusCode == 200
          ? (jsonDecode(response.body) as Map<String, dynamic>)['tag_name']
          : null;
      if (!mounted) return;
      setState(() => _updateMessage = tag is String
          ? 'Latest release on GitHub: $tag. This build: v3.1.0-beta.4.'
          : 'Could not check right now. Try again on Wi-Fi.');
    } catch (_) {
      if (mounted) {
        setState(() =>
            _updateMessage = 'Could not check right now. Try again on Wi-Fi.');
      }
    }
  }

  Future<void> _native(String method) async {
    try {
      await _device.invokeMethod<bool>(method);
    } catch (_) {}
  }

  Future<File> _logFile() async {
    final dir = await getApplicationDocumentsDirectory();
    return File('${dir.path}/server-console-log.txt');
  }

  Future<void> _loadLog() async {
    try {
      final file = await _logFile();
      if (await file.exists()) {
        final lines = await file.readAsLines();
        _log
          ..clear()
          ..addAll(lines.take(30));
      }
    } catch (_) {}
  }

  Future<void> _persistLog() async {
    try {
      await (await _logFile()).writeAsString(_log.join('\n'));
    } catch (_) {}
  }

  Future<void> _exportLog() async {
    await Clipboard.setData(ClipboardData(text: _log.join('\n')));
    _note('Log copied');
  }

  Future<void> _exportSettings() async {
    await Clipboard.setData(
        ClipboardData(text: jsonEncode(_settings.toJson())));
    _note('Settings copied');
  }

  Future<void> _importSettings() async {
    final controller = TextEditingController();
    final text = await showDialog<String>(
      context: context,
      builder: (_) => AlertDialog(
        title: const Text('Import settings'),
        content: TextField(
            controller: controller,
            maxLines: 4,
            decoration:
                const InputDecoration(hintText: 'Paste exported settings')),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Cancel')),
          FilledButton(
              onPressed: () => Navigator.pop(context, controller.text),
              child: const Text('Import')),
        ],
      ),
    );
    if (text == null || text.trim().isEmpty) return;
    try {
      _settings.load(jsonDecode(text) as Map<String, dynamic>);
      _restartTimer();
      _restartStandby();
      await _save();
      if (mounted) setState(() {});
      _note('Settings imported');
    } catch (_) {
      _note('Import failed');
    }
  }

  Future<void> _toggleForward() async {
    if (_forward != null) {
      await _forward!.close();
      _forward = null;
      if (mounted) setState(() => _forwardStatus = '');
      _note('Port forwarding stopped');
      return;
    }
    final listen = TextEditingController(text: '8080');
    final target = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (_) => AlertDialog(
        title: const Text('Port forwarding'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(
              controller: listen,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'Listen on port')),
          TextField(
              controller: target,
              decoration: const InputDecoration(
                  labelText: 'Forward to host:port',
                  hintText: '192.168.1.50:80')),
          const Text(
              'Anyone on this Wi-Fi can reach the target through this phone while it runs.'),
        ]),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text('Cancel')),
          FilledButton(
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Start')),
        ],
      ),
    );
    if (ok != true) return;
    final port = int.tryParse(listen.text.trim());
    final parts = target.text.trim().split(':');
    final targetPort = parts.length == 2 ? int.tryParse(parts[1]) : null;
    if (port == null || port < 1024 || port > 65535 || targetPort == null) {
      _note('Port forwarding: check ports');
      return;
    }
    try {
      final server = await ServerSocket.bind(InternetAddress.anyIPv4, port);
      _forward = server;
      server.listen((client) async {
        try {
          final upstream = await Socket.connect(parts[0], targetPort,
              timeout: const Duration(seconds: 10));
          client.listen(upstream.add,
              onDone: upstream.destroy, onError: (_) => upstream.destroy());
          upstream.listen(client.add,
              onDone: client.destroy, onError: (_) => client.destroy());
        } catch (_) {
          client.destroy();
        }
      });
      if (mounted) {
        setState(() =>
            _forwardStatus = 'Forwarding :$port → ${target.text.trim()}');
      }
      _note('Port forwarding on :$port');
    } catch (_) {
      _note('Port forwarding failed');
    }
  }

  Future<void> _addPhone() async {
    final controller = TextEditingController();
    final address = await showDialog<String>(
      context: context,
      builder: (_) => AlertDialog(
        title: const Text('Add your phone'),
        content: TextField(
            controller: controller,
            decoration: const InputDecoration(
                hintText: '192.168.1.40:8080 or dashboard link')),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Cancel')),
          FilledButton(
              onPressed: () => Navigator.pop(context, controller.text.trim()),
              child: const Text('Add')),
        ],
      ),
    );
    if (address == null || address.isEmpty) return;
    setState(() => _settings.phones = [..._settings.phones, address]);
    await _save();
    _pingPhone(address);
  }

  Future<void> _pingPhone(String address) async {
    final url = address.startsWith('http') ? address : 'http://$address';
    final watch = Stopwatch()..start();
    try {
      final response =
          await http.get(Uri.parse(url)).timeout(const Duration(seconds: 5));
      watch.stop();
      if (mounted) {
        setState(() => _phoneStatus[address] =
            'Reachable · ${watch.elapsedMilliseconds} ms · HTTP ${response.statusCode}');
      }
    } catch (_) {
      if (mounted) setState(() => _phoneStatus[address] = 'Offline');
    }
  }

  ThemeData _theme(BuildContext context) {
    final seed = const Color(0xff147457);
    switch (_settings.theme) {
      case 'light':
        return ThemeData(colorSchemeSeed: seed, brightness: Brightness.light);
      case 'dark':
        return ThemeData(colorSchemeSeed: seed, brightness: Brightness.dark);
      case 'oled':
        return ThemeData(
          colorSchemeSeed: seed,
          brightness: Brightness.dark,
          scaffoldBackgroundColor: Colors.black,
          cardTheme: const CardThemeData(color: Color(0xff0d1512)),
        );
      default:
        return Theme.of(context);
    }
  }

  bool get _ready => _health?['ready'] == true;
  bool get _hot => _health?['overheating'] == true;

  String _gib(Object? bytes) => bytes is int && bytes >= 0
      ? '${(bytes / 1073741824).toStringAsFixed(1)} GiB'
      : '—';

  Widget _statusBanner() {
    final color = _hot
        ? const Color(0xff5c1a12)
        : _ready
            ? const Color(0xff103c34)
            : const Color(0xff3a3423);
    final icon = _hot
        ? Icons.thermostat_outlined
        : _ready
            ? Icons.check_circle_outline
            : Icons.info_outline;
    final title = _hot
        ? _t('Phone is hot', 'फ़ोन गर्म है', 'ফোন গরম')
        : _ready
            ? _t('Ready to serve', 'सर्वर तैयार है', 'সার্ভার প্রস্তুত')
            : _t('Check this phone', 'फ़ोन जाँचें', 'ফোন পরীক্ষা করুন');
    final detail = _hot
        ? _t('Let it cool before starting the receiver.',
            'रिसीवर शुरू करने से पहले ठंडा होने दें।',
            'রিসিভার চালুর আগে ঠান্ডা হতে দিন।')
        : _wifi == null
            ? _t('Connect to private home Wi-Fi to receive files.',
                'फ़ाइल लेने के लिए घर के वाई-फ़ाई से जोड़ें।',
                'ফাইল নিতে বাড়ির ওয়াই-ফাইয়ে যুক্ত হোন।')
            : '${_t('On your home network', 'आपके घर के नेटवर्क पर', 'আপনার হোম নেটওয়ার্কে')} · $_wifi';
    return Card(
      color: color,
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Row(children: [
          Icon(icon, color: const Color(0xffadf6ce), size: 36),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title,
                      style: const TextStyle(
                          color: Colors.white,
                          fontSize: 20,
                          fontWeight: FontWeight.w700)),
                  Text(detail, style: const TextStyle(color: Colors.white70)),
                  if (_health?['model'] is String)
                    Text('${_health!['model']} · ${_wifi == null ? 'Offline' : 'Online'}',
                        style: const TextStyle(color: Colors.white54)),
                  const SizedBox(height: 10),
                  Wrap(spacing: 8, children: [
                    FilledButton.icon(
                      onPressed: () => Navigator.pop(context),
                      icon: const Icon(Icons.power_settings_new, size: 18),
                      label: Text(_t('Start server', 'सर्वर शुरू करें', 'সার্ভার চালু করুন')),
                    ),
                    if (_wifi != null) ...[
                      OutlinedButton.icon(
                        onPressed: () async {
                          await Clipboard.setData(ClipboardData(text: _wifi!));
                          _note('Address copied');
                        },
                        icon: const Icon(Icons.copy, size: 18),
                        label: const Text('Copy'),
                      ),
                      OutlinedButton.icon(
                        onPressed: () async {
                          try {
                            await _device.invokeMethod<bool>(
                                'shareText', 'BharatBox Pocket Server: $_wifi');
                          } catch (_) {}
                        },
                        icon: const Icon(Icons.share_outlined, size: 18),
                        label: const Text('Share'),
                      ),
                    ],
                  ]),
                ]),
          ),
          IconButton(
            onPressed: _refresh,
            icon: const Icon(Icons.refresh, color: Colors.white),
            tooltip: _t('Refresh', 'ताज़ा करें', 'রিফ্রেশ'),
          ),
        ]),
      ),
    );
  }

  Widget _tile(String label, String value, IconData icon) => Card(
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Icon(icon, size: 22),
            const SizedBox(height: 8),
            Text(value,
                style: const TextStyle(
                    fontSize: 17, fontWeight: FontWeight.w700)),
            Text(label, style: Theme.of(context).textTheme.bodySmall),
          ]),
        ),
      );

  Widget _action(IconData icon, String title, String subtitle,
          VoidCallback onTap) =>
      Card(
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(12),
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(icon, size: 24),
                  const SizedBox(height: 6),
                  Text(title,
                      style: const TextStyle(fontWeight: FontWeight.w700)),
                  Text(subtitle,
                      style: Theme.of(context).textTheme.bodySmall),
                ]),
          ),
        ),
      );

  Widget _overview() {
    final percent = _health?['percent'];
    final temp = _health?['temperature'];
    final tiles = <Widget>[
      _tile(_t('Battery', 'बैटरी', 'ব্যাটারি'),
          percent is int ? '$percent%' : '—', Icons.battery_charging_full),
      _tile(
          _t('Temperature', 'तापमान', 'তাপমাত্রা'),
          temp is num ? '${temp.toStringAsFixed(1)} °C' : '—',
          Icons.thermostat_outlined),
      _tile(
          _t('Memory free', 'खाली मेमोरी', 'খালি মেমোরি'),
          '${_readings['RAM available'] ?? '—'} / ${_gib(_health?['totalRam'])}',
          Icons.memory),
      _tile(
          _t('Storage free', 'खाली स्टोरेज', 'খালি স্টোরেজ'),
          _drives.isEmpty
              ? '—'
              : '${_gib(_drives.first['free'])} / ${_gib(_drives.first['total'])}',
          Icons.storage_outlined),
      _tile(
          'App CPU${_health?['cores'] is int ? ' · ${_health!['cores']} cores' : ''}',
          _readings['App CPU (1 core)'] ?? '—',
          Icons.speed_outlined),
      _tile(_t('Network', 'नेटवर्क', 'নেটওয়ার্ক'),
          '↓ ${_readings['App receive'] ?? '—'}  ↑ ${_readings['App send'] ?? '—'}',
          Icons.wifi_outlined),
    ];
    return ListView(padding: const EdgeInsets.all(18), children: [
      _statusBanner(),
      const SizedBox(height: 14),
      GridView.count(
        crossAxisCount: 2,
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        mainAxisSpacing: 4,
        crossAxisSpacing: 4,
        childAspectRatio: 1.55,
        children: tiles,
      ),
      const SizedBox(height: 14),
      Text(_t('Services', 'सेवाएँ', 'সেবা'),
          style: Theme.of(context).textTheme.titleMedium),
      Card(
        child: ListTile(
          leading: Icon(_health?['serviceRunning'] == true
              ? Icons.cloud_done_outlined
              : Icons.cloud_off_outlined),
          title: Text(_health?['serviceRunning'] == true
              ? _t('Receiver running', 'रिसीवर चल रहा है', 'রিসিভার চলছে')
              : _t('No receiver running', 'कोई रिसीवर नहीं चल रहा',
                  'কোনো রিসিভার চলছে না')),
          subtitle: Text(_t(
              'Personal Cloud, browser dashboard and hosted pages appear here while a session is live.',
              'सत्र चलने पर Personal Cloud, ब्राउज़र डैशबोर्ड और होस्ट पेज यहाँ दिखेंगे।',
              'সেশন চললে Personal Cloud, ব্রাউজার ড্যাশবোর্ড ও হোস্ট পেজ এখানে দেখা যাবে।')),
        ),
      ),
      const SizedBox(height: 10),
      Text(_t('Quick actions', 'झटपट काम', 'দ্রুত কাজ'),
          style: Theme.of(context).textTheme.titleMedium),
      const SizedBox(height: 6),
      GridView.count(
        crossAxisCount: 2,
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        mainAxisSpacing: 4,
        crossAxisSpacing: 4,
        childAspectRatio: 1.9,
        children: [
          _action(Icons.folder_open_outlined,
              _t('Files', 'फ़ाइलें', 'ফাইল'),
              _t('Pocket inbox', 'Pocket इनबॉक्स', 'Pocket ইনবক্স'),
              () => Navigator.pop(context)),
          _action(Icons.apps_outlined, _t('Services', 'सेवाएँ', 'সেবা'),
              _t('Built-in library', 'अंदर बनी लाइब्रेरी', 'ভেতরের লাইব্রেরি'),
              () => setState(() => _tab = 1)),
          _action(Icons.web_outlined,
              _t('Host a page', 'पेज होस्ट करें', 'পেজ হোস্ট করুন'),
              _t('One HTML file', 'एक HTML फ़ाइल', 'একটি HTML ফাইল'),
              () => Navigator.pop(context)),
          _action(Icons.nightlight_outlined, 'Dock',
              _t('Standby clock', 'स्टैंडबाय घड़ी', 'স্ট্যান্ডবাই ঘড়ি'),
              _openDock),
          _action(Icons.settings_outlined,
              _t('Control panel', 'कंट्रोल पैनल', 'কন্ট্রোল প্যানেল'),
              _t('Every setting', 'हर सेटिंग', 'সব সেটিংস'),
              () => setState(() => _tab = 2)),
          _action(Icons.receipt_long_outlined,
              _t('Service logs', 'सेवा लॉग', 'সেবা লগ'),
              _t('Recent activity', 'हाल की गतिविधि', 'সাম্প্রতিক কার্যকলাপ'),
              () => setState(() {})),
        ],
      ),
      const SizedBox(height: 10),
      Text(_t('Activity', 'गतिविधि', 'কার্যকলাপ'),
          style: Theme.of(context).textTheme.titleMedium),
      if (_log.isEmpty)
        Text(_t('Nothing yet this session.', 'इस सत्र में अभी कुछ नहीं।',
            'এই সেশনে এখনো কিছু নেই।')),
      for (final entry in _log)
        ListTile(
          dense: true,
          leading: const Icon(Icons.circle, size: 8),
          title: Text(entry),
        ),
    ]);
  }

  Widget _services() {
    final query = _search.text.trim().toLowerCase();
    final visible = _catalog.where((s) =>
        query.isEmpty ||
        s.name.toLowerCase().contains(query) ||
        s.category.toLowerCase().contains(query) ||
        s.summary.toLowerCase().contains(query));
    return ListView(padding: const EdgeInsets.all(18), children: [
      Text(
          _t('Built into BharatBox. Nothing extra to install.',
              'BharatBox में ही बना है। अलग से कुछ इंस्टॉल नहीं करना।',
              'BharatBox-এর মধ্যেই তৈরি। আলাদা কিছু ইনস্টল করতে হবে না।'),
          style: Theme.of(context).textTheme.bodyMedium),
      const SizedBox(height: 12),
      TextField(
        controller: _search,
        onChanged: (_) => setState(() {}),
        decoration: InputDecoration(
          prefixIcon: const Icon(Icons.search),
          labelText: _t('Search services', 'सेवा खोजें', 'সেবা খুঁজুন'),
          border: const OutlineInputBorder(),
        ),
      ),
      const SizedBox(height: 8),
      for (final service in visible)
        Card(
          child: ListTile(
            leading: Icon(service.icon, size: 30),
            title: Text(service.name),
            subtitle: Text('${service.category} · ${service.summary}'),
            trailing: Chip(
                label: Text(_t('Built-in', 'अंदर बना', 'ভেতরে তৈরি'))),
            onTap: () => showDialog<void>(
              context: context,
              builder: (dialogContext) => AlertDialog(
                title: Text(service.name),
                content: Text(service.detail),
                actions: [
                  TextButton(
                      onPressed: () => Navigator.pop(dialogContext),
                      child: Text(_t('Close', 'बंद करें', 'বন্ধ করুন'))),
                  FilledButton(
                    onPressed: () {
                      Navigator.pop(dialogContext);
                      Navigator.pop(context);
                    },
                    child: Text(_t('Open Pocket Server', 'Pocket Server खोलें',
                        'Pocket Server খুলুন')),
                  ),
                ],
              ),
            ),
          ),
        ),
      if (visible.isEmpty)
        Padding(
          padding: const EdgeInsets.all(24),
          child: Text(_t('No service matches that search.',
              'इस खोज से कोई सेवा नहीं मिली।', 'এই খোঁজে কোনো সেবা মেলেনি।')),
        ),
    ]);
  }

  Widget _section(String title, List<Widget> children) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(4, 18, 4, 6),
            child: Text(title,
                style: Theme.of(context).textTheme.titleMedium),
          ),
          Card(child: Column(children: children)),
        ],
      );

  Widget _choice(String label, bool selected, VoidCallback onTap) =>
      ChoiceChip(label: Text(label), selected: selected, onSelected: (_) => onTap());

  Widget _settingsTab() {
    return ListView(padding: const EdgeInsets.all(18), children: [
      _section(_t('Appearance', 'दिखावट', 'চেহারা'), [
        ListTile(
          leading: const Icon(Icons.palette_outlined),
          title: Text(_t('Console theme', 'कंसोल थीम', 'কনসোল থিম')),
          subtitle: Wrap(spacing: 8, children: [
            _choice(_t('System', 'सिस्टम', 'সিস্টেম'),
                _settings.theme == 'system', () => _setTheme('system')),
            _choice(_t('Light', 'हल्का', 'হালকা'), _settings.theme == 'light',
                () => _setTheme('light')),
            _choice(_t('Dark', 'गहरा', 'গাঢ়'), _settings.theme == 'dark',
                () => _setTheme('dark')),
            _choice('OLED black', _settings.theme == 'oled',
                () => _setTheme('oled')),
          ]),
        ),
        ListTile(
          leading: const Icon(Icons.language_outlined),
          title: Text(_t('Language', 'भाषा', 'ভাষা')),
          subtitle: Wrap(spacing: 8, children: [
            for (final code in ['EN', 'हिन्दी', 'বাংলা'])
              _choice(code, _settings.language == code, () {
                setState(() => _settings.language = code);
                _note('Language set to $code');
                _save();
              }),
          ]),
        ),
      ]),
      _section(_t('Access & safety', 'पहुँच और सुरक्षा', 'অ্যাক্সেস ও নিরাপত্তা'), [
        ListTile(
          leading: const Icon(Icons.wifi_outlined),
          title: Text(_t('Home network', 'घर का नेटवर्क', 'হোম নেটওয়ার্ক')),
          subtitle: Text(_wifi ??
              _t('Not on private Wi-Fi right now.',
                  'अभी निजी वाई-फ़ाई पर नहीं है।',
                  'এখন ব্যক্তিগত ওয়াই-ফাইয়ে নেই।')),
        ),
        ListTile(
          leading: const Icon(Icons.lock_outline),
          title: Text(_t('Private QR sessions', 'निजी QR सत्र', 'ব্যক্তিগত QR সেশন')),
          subtitle: Text(_t(
              'Receiving only starts when you create a Personal Cloud. Links expire and stay on trusted Wi-Fi.',
              'लेना तभी शुरू होता है जब आप Personal Cloud बनाएँ। लिंक समय के बाद बंद हो जाते हैं।',
              'Personal Cloud তৈরি করলেই নেওয়া শুরু হয়। লিঙ্কের মেয়াদ শেষ হয়ে যায়।')),
        ),
        ListTile(
          leading: const Icon(Icons.thermostat_outlined),
          title: Text(_t('Battery & heat guard', 'बैटरी और गर्मी सुरक्षा',
              'ব্যাটারি ও তাপ সুরক্ষা')),
          subtitle: Text(_t(
              'The receiver stops itself on low battery or high temperature.',
              'कम बैटरी या ज़्यादा गर्मी पर रिसीवर खुद रुक जाता है।',
              'কম ব্যাটারি বা বেশি তাপে রিসিভার নিজে থেমে যায়।')),
        ),
      ]),
      _section(_t('Storage', 'स्टोरेज', 'স্টোরেজ'), [
        if (_drives.isEmpty)
          ListTile(
            leading: const Icon(Icons.storage_outlined),
            title: Text(_t('No drive detected', 'कोई ड्राइव नहीं मिली',
                'কোনো ড্রাইভ পাওয়া যায়নি')),
          ),
        for (final drive in _drives)
          ListTile(
            leading: const Icon(Icons.storage_outlined),
            title: Text('${drive['name']}'),
            subtitle: Text(
                '${_gib(drive['free'])} ${_t('free of', 'खाली, कुल', 'খালি, মোট')} ${_gib(drive['total'])}'),
          ),
      ]),
      _section(_t('Display', 'डिस्प्ले', 'ডিসপ্লে'), [
        SwitchListTile(
          secondary: const Icon(Icons.screen_lock_portrait_outlined),
          title: Text(_t('Keep screen on', 'स्क्रीन चालू रखें', 'স্ক্রিন চালু রাখুন')),
          subtitle: Text(_t('While the console is open.',
              'जब तक कंसोल खुला है।', 'কনসোল খোলা থাকা পর্যন্ত।')),
          value: _settings.keepScreenOn,
          onChanged: (value) {
            setState(() => _settings.keepScreenOn = value);
            _applyKeepScreenOn(value);
            _save();
          },
        ),
        SwitchListTile(
          secondary: const Icon(Icons.palette_outlined),
          title: Text(_t('Wallpaper colours', 'वॉलपेपर रंग', 'ওয়ালপেপার রঙ')),
          subtitle: Text(_accent == null
              ? _t('Needs Android 12 or newer.',
                  'Android 12 या नया चाहिए।', 'Android 12 বা নতুন লাগবে।')
              : _t('Use your wallpaper accent colour.',
                  'वॉलपेपर का रंग इस्तेमाल करें।',
                  'ওয়ালপেপারের রঙ ব্যবহার করুন।')),
          value: _settings.wallpaperColours,
          onChanged: _accent == null
              ? null
              : (value) {
                  setState(() => _settings.wallpaperColours = value);
                  _save();
                },
        ),
        SwitchListTile(
          secondary: const Icon(Icons.nightlight_outlined),
          title: Text(_t('Burn-in protection', 'बर्न-इन सुरक्षा', 'বার্ন-ইন সুরক্ষা')),
          subtitle: Text(_t('Dock clock drifts a little to protect OLED screens.',
              'OLED स्क्रीन बचाने के लिए Dock घड़ी थोड़ी हिलती है।',
              'OLED স্ক্রিন বাঁচাতে Dock ঘড়ি একটু সরে।')),
          value: _settings.burnInProtection,
          onChanged: (value) {
            setState(() => _settings.burnInProtection = value);
            _save();
          },
        ),
        ListTile(
          leading: const Icon(Icons.bedtime_outlined),
          title: Text(_t('Standby Dock after', 'इसके बाद स्टैंडबाय Dock',
              'এর পরে স্ট্যান্ডবাই Dock')),
          subtitle: Wrap(spacing: 8, children: [
            _choice(_t('Never', 'कभी नहीं', 'কখনো নয়'),
                _settings.standbyMinutes == 0, () => _setStandby(0)),
            _choice('2 min', _settings.standbyMinutes == 2,
                () => _setStandby(2)),
            _choice('5 min', _settings.standbyMinutes == 5,
                () => _setStandby(5)),
            _choice('10 min', _settings.standbyMinutes == 10,
                () => _setStandby(10)),
          ]),
        ),
        ListTile(
          leading: const Icon(Icons.nightlight_round),
          title: const Text('Dock'),
          subtitle: Text(_t('Standby clock and status while charging.',
              'चार्ज करते समय स्टैंडबाय घड़ी और स्थिति।',
              'চার্জের সময় স্ট্যান্ডবাই ঘড়ি ও অবস্থা।')),
          trailing: const Icon(Icons.chevron_right),
          onTap: _openDock,
        ),
      ]),
      _section(_t('Security', 'सुरक्षा', 'নিরাপত্তা'), [
        SwitchListTile(
          secondary: const Icon(Icons.fingerprint),
          title: Text(_t('App lock', 'ऐप लॉक', 'অ্যাপ লক')),
          subtitle: Text(_t('Ask for biometrics when the console opens.',
              'कंसोल खुलने पर बायोमेट्रिक माँगें।',
              'কনসোল খুললে বায়োমেট্রিক চান।')),
          value: _settings.appLock,
          onChanged: (value) {
            setState(() => _settings.appLock = value);
            _save();
          },
        ),
      ]),
      _section(_t('Phone & permissions', 'फ़ोन और अनुमतियाँ',
          'ফোন ও অনুমতি'), [
        ListTile(
          leading: const Icon(Icons.battery_saver_outlined),
          title: Text(_t('Background running', 'बैकग्राउंड में चलना',
              'ব্যাকগ্রাউন্ডে চলা')),
          subtitle: Text(_t(
              'Allow BharatBox to keep receiving with the screen off.',
              'स्क्रीन बंद होने पर भी BharatBox को लेने दें।',
              'স্ক্রিন বন্ধ থাকলেও BharatBox-কে নিতে দিন।')),
          trailing: const Icon(Icons.open_in_new, size: 18),
          onTap: () => _native('batterySettings'),
        ),
        ListTile(
          leading: const Icon(Icons.admin_panel_settings_outlined),
          title: Text(_t('App permissions', 'ऐप अनुमतियाँ', 'অ্যাপ অনুমতি')),
          subtitle: Text(_t('Camera, notifications and storage in Android settings.',
              'Android सेटिंग में कैमरा, नोटिफ़िकेशन और स्टोरेज।',
              'Android সেটিংসে ক্যামেরা, নোটিফিকেশন ও স্টোরেজ।')),
          trailing: const Icon(Icons.open_in_new, size: 18),
          onTap: () => _native('appSettings'),
        ),
      ]),
      _section(_t('Server', 'सर्वर', 'সার্ভার'), [
        SwitchListTile(
          secondary: const Icon(Icons.restart_alt),
          title: Text(_t('Start on boot', 'बूट पर शुरू करें', 'বুটে চালু করুন')),
          subtitle: Text(_t(
              'Open BharatBox after the phone restarts. Android may still ask you to unlock first.',
              'फ़ोन रीस्टार्ट के बाद BharatBox खोलें। Android पहले अनलॉक माँग सकता है।',
              'ফোন রিস্টার্টের পর BharatBox খুলুন। Android আগে আনলক চাইতে পারে।')),
          value: _settings.startOnBoot,
          onChanged: (value) async {
            setState(() => _settings.startOnBoot = value);
            try {
              await _device.invokeMethod<bool>('startOnBoot', value);
            } catch (_) {}
            _save();
          },
        ),
      ]),
      _section(_t('Tools', 'औज़ार', 'সরঞ্জাম'), [
        ListTile(
          leading: const Icon(Icons.videocam_outlined),
          title: Text(_t('Camera live view', 'कैमरा लाइव', 'ক্যামেরা লাইভ')),
          subtitle: Text(_t('Opt-in only. Microphone stays off.',
              'सिर्फ़ आपकी मर्ज़ी से। माइक बंद रहेगा।',
              'শুধু আপনার ইচ্ছায়। মাইক বন্ধ থাকবে।')),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => Navigator.push<void>(context,
              MaterialPageRoute(builder: (_) => const CameraScreen())),
        ),
        ListTile(
          leading: const Icon(Icons.swap_horiz),
          title: Text(_t('Port forwarding', 'पोर्ट फ़ॉरवर्डिंग', 'পোর্ট ফরওয়ার্ডিং')),
          subtitle: Text(_forwardStatus.isEmpty
              ? _t('Relay a LAN port through this phone.',
                  'इस फ़ोन से LAN पोर्ट आगे भेजें।',
                  'এই ফোন দিয়ে LAN পোর্ট পাঠান।')
              : _forwardStatus),
          trailing: Text(_forward == null ? 'Start' : 'Stop'),
          onTap: _toggleForward,
        ),
        ListTile(
          leading: const Icon(Icons.receipt_long_outlined),
          title: Text(_t('Export service logs', 'सेवा लॉग भेजें', 'সেবা লগ পাঠান')),
          subtitle: Text(_t('Copies the activity log. Logs stay on this phone.',
              'गतिविधि लॉग कॉपी करता है। लॉग इसी फ़ोन पर रहते हैं।',
              'কার্যকলাপ লগ কপি করে। লগ এই ফোনেই থাকে।')),
          onTap: _exportLog,
        ),
        ListTile(
          leading: const Icon(Icons.backup_outlined),
          title: Text(_t('Settings backup', 'सेटिंग बैकअप', 'সেটিংস ব্যাকআপ')),
          subtitle: Text(_t('Export or import console settings.',
              'कंसोल सेटिंग भेजें या लाएँ।', 'কনসোল সেটিংস পাঠান বা আনুন।')),
          trailing: Wrap(children: [
            TextButton(onPressed: _exportSettings, child: const Text('Export')),
            TextButton(onPressed: _importSettings, child: const Text('Import')),
          ]),
        ),
      ]),
      _section(_t('Your phones', 'आपके फ़ोन', 'আপনার ফোন'), [
        for (final phone in _settings.phones)
          ListTile(
            leading: const Icon(Icons.phone_android_outlined),
            title: Text(phone),
            subtitle: Text(_phoneStatus[phone] ?? 'Tap to check'),
            trailing: IconButton(
              icon: const Icon(Icons.close),
              onPressed: () {
                setState(() => _settings.phones =
                    _settings.phones.where((p) => p != phone).toList());
                _save();
              },
            ),
            onTap: () => _pingPhone(phone),
          ),
        ListTile(
          leading: const Icon(Icons.add),
          title: Text(_t('Add a phone', 'फ़ोन जोड़ें', 'ফোন যোগ করুন')),
          subtitle: Text(_t('Pair another BharatBox phone by its address.',
              'दूसरे BharatBox फ़ोन को उसके पते से जोड़ें।',
              'অন্য BharatBox ফোন তার ঠিকানা দিয়ে যোগ করুন।')),
          onTap: _addPhone,
        ),
      ]),
      _section(_t('Console', 'कंसोल', 'কনসোল'), [
        ListTile(
          leading: const Icon(Icons.refresh_outlined),
          title: Text(_t('Vitals refresh', 'वाइटल ताज़ा करना', 'ভাইটাল রিফ্রেশ')),
          subtitle: Wrap(spacing: 8, children: [
            _choice('4s', _settings.refreshSeconds == 4,
                () => _setRefresh(4)),
            _choice('10s', _settings.refreshSeconds == 10,
                () => _setRefresh(10)),
            _choice(_t('Manual', 'हाथ से', 'হাতে'),
                _settings.refreshSeconds == 0, () => _setRefresh(0)),
          ]),
        ),
        SwitchListTile(
          secondary: const Icon(Icons.receipt_long_outlined),
          title: Text(_t('Activity log', 'गतिविधि लॉग', 'কার্যকলাপ লগ')),
          subtitle: Text(_t('Keep a short list on the Overview tab.',
              'Overview पर छोटी सूची रखें।', 'Overview-তে ছোট তালিকা রাখুন।')),
          value: _settings.activityLog,
          onChanged: (value) {
            setState(() {
              _settings.activityLog = value;
              if (!value) _log.clear();
            });
            _save();
          },
        ),
        const ListTile(
          leading: Icon(Icons.info_outline),
          title: Text('BharatBox Server Console'),
          subtitle: Text(
              'Built by BharatBox, inside BharatBox. No other server app needed.'),
        ),
        ListTile(
          leading: const Icon(Icons.system_update_outlined),
          title: Text(_t('App updates', 'ऐप अपडेट', 'অ্যাপ আপডেট')),
          subtitle: Text(_updateMessage.isEmpty
              ? _t('Check GitHub for a newer BharatBox release.',
                  'नए BharatBox रिलीज़ के लिए GitHub देखें।',
                  'নতুন BharatBox রিলিজের জন্য GitHub দেখুন।')
              : _updateMessage),
          trailing: const Icon(Icons.chevron_right),
          onTap: _checkUpdates,
        ),
      ]),
      const SizedBox(height: 24),
    ]);
  }

  void _setTheme(String theme) {
    setState(() => _settings.theme = theme);
    _note('Theme set to $theme');
    _save();
  }

  void _setStandby(int minutes) {
    setState(() => _settings.standbyMinutes = minutes);
    _restartStandby();
    _save();
  }

  void _setRefresh(int seconds) {
    setState(() => _settings.refreshSeconds = seconds);
    _restartTimer();
    _save();
  }

  @override
  Widget build(BuildContext context) {
    return Theme(
      data: _theme(context),
      child: Scaffold(
        appBar: AppBar(
          title: Text(_t('Server Console', 'सर्वर कंसोल', 'সার্ভার কনসোল')),
        ),
        body: SafeArea(
          // Open immediately with defaults instead of gating the whole
          // console on settings/log restore: a slow or unavailable
          // platform channel must never leave it stuck on a spinner.
          // Restore runs in the background and setState applies the
          // saved settings (theme, language, app lock) when ready.
          child: _locked
                  ? Center(
                      child: Column(mainAxisSize: MainAxisSize.min, children: [
                        const Icon(Icons.lock_outline, size: 56),
                        const SizedBox(height: 16),
                        Text(_t('Console locked', 'कंसोल लॉक है', 'কনসোল লক'),
                            style: Theme.of(context).textTheme.titleLarge),
                        const SizedBox(height: 16),
                        FilledButton.icon(
                          onPressed: _unlock,
                          icon: const Icon(Icons.fingerprint),
                          label: Text(_t('Unlock', 'खोलें', 'খুলুন')),
                        ),
                      ]),
                    )
                  : Listener(
                      onPointerDown: (_) => _restartStandby(),
                      child: IndexedStack(
                  index: _tab,
                        children: [_overview(), _services(), _settingsTab()],
                      ),
                    ),
        ),
        bottomNavigationBar: NavigationBar(
          selectedIndex: _tab,
          onDestinationSelected: (index) => setState(() => _tab = index),
          destinations: [
            NavigationDestination(
                icon: const Icon(Icons.monitor_heart_outlined),
                label: _t('Overview', 'झलक', 'সারসংক্ষেপ')),
            NavigationDestination(
                icon: const Icon(Icons.apps_outlined),
                label: _t('Services', 'सेवाएँ', 'সেবা')),
            NavigationDestination(
                icon: const Icon(Icons.settings_outlined),
                label: _t('Settings', 'सेटिंग', 'সেটিংস')),
          ],
        ),
      ),
    );
  }
}


/// Standby clock for a charging spare phone, with optional pixel drift.
class _DockScreen extends StatefulWidget {
  const _DockScreen({
    required this.burnInProtection,
    required this.health,
    required this.wifi,
  });
  final bool burnInProtection;
  final Map<String, dynamic>? health;
  final String? wifi;

  @override
  State<_DockScreen> createState() => _DockScreenState();
}

class _DockScreenState extends State<_DockScreen> {
  static const _device = MethodChannel('bharatbox/pocket');
  Timer? _timer;
  DateTime _now = DateTime.now();
  int _shift = 0;

  @override
  void initState() {
    super.initState();
    _device.invokeMethod<bool>('keepScreenOn', true).catchError((_) => false);
    _timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      setState(() {
        _now = DateTime.now();
        if (widget.burnInProtection && _now.second == 0) {
          _shift = (_shift + 1) % 5;
        }
      });
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _device.invokeMethod<bool>('keepScreenOn', false).catchError((_) => false);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final percent = widget.health?['percent'];
    final temp = widget.health?['temperature'];
    final clock =
        '${_now.hour.toString().padLeft(2, '0')}:${_now.minute.toString().padLeft(2, '0')}';
    return Scaffold(
      backgroundColor: Colors.black,
      body: GestureDetector(
        onTap: () => Navigator.pop(context),
        child: Center(
          child: Transform.translate(
            offset: Offset((_shift - 2) * 3.0, (_shift % 3 - 1) * 3.0),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              Text(clock,
                  style: const TextStyle(
                      color: Colors.white,
                      fontSize: 92,
                      fontWeight: FontWeight.w200)),
              Text(
                '${_now.day}/${_now.month}/${_now.year}'
                '${percent is int ? ' · $percent%' : ''}'
                '${temp is num ? ' · ${temp.toStringAsFixed(0)} °C' : ''}'
                '${widget.wifi == null ? '' : ' · ${widget.wifi}'}',
                style: const TextStyle(color: Colors.white54, fontSize: 16),
              ),
              const SizedBox(height: 18),
              const Text('BharatBox · tap to exit Dock',
                  style: TextStyle(color: Colors.white38)),
            ]),
          ),
        ),
      ),
    );
  }
}
