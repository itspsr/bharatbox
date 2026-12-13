import 'demo.dart';
import 'connect.dart';
import 'package:material_ui/material_ui.dart';
import 'package:http/http.dart' as http;
import 'package:image_picker/image_picker.dart';
import 'package:local_auth/local_auth.dart';
import 'backup.dart';

void main() => runApp(MaterialApp(
  title: 'BharatBox',
  theme: ThemeData(colorSchemeSeed: Colors.teal),
  darkTheme: ThemeData(colorSchemeSeed: Colors.teal, brightness: Brightness.dark),
  home: const LaunchScreen(),
));

class LaunchScreen extends StatefulWidget {
  const LaunchScreen({super.key});
  @override
  State<LaunchScreen> createState() => _LaunchState();
}

class _LaunchState extends State<LaunchScreen> {
  bool ready = false;
  @override
  void initState() {
    super.initState();
    Future<void>.delayed(const Duration(seconds: 2), () {
      if (mounted) setState(() => ready = true);
    });
  }

  @override
  Widget build(BuildContext context) => ready ? const BackupScreen() : Scaffold(
    backgroundColor: const Color(0xff163b2d),
    body: Center(child: Column(mainAxisSize: MainAxisSize.min, children: [
      Image.asset('assets/brand.png', width: 148),
      const Text('BharatBox', style: TextStyle(fontSize: 36, color: Colors.white, fontWeight: FontWeight.w800)),
      const Text('Your cloud. Your server.', style: TextStyle(color: Color(0xffb9db99))),
    ])),
  );
}

class BackupScreen extends StatefulWidget {
  const BackupScreen({super.key});
  @override
  State<BackupScreen> createState() => _BackupState();
}

class _BackupState extends State<BackupScreen> with WidgetsBindingObserver {
  final server = TextEditingController();
  final email = TextEditingController();
  final password = TextEditingController();
  final code = TextEditingController();
  final auth = LocalAuthentication();
  BackupApi? api;
  bool locked = false;
  bool busy = false;
  double? progress;
  String message = '';

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    for (final c in [server, email, password, code]) {
      c.dispose();
    }
    api?.client.close();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused || state == AppLifecycleState.hidden) {
      setState(() {
        if (api != null) locked = true;
        password.clear();
        code.clear();
      });
    }
  }

  Future<bool> verify() => auth.authenticate(
    localizedReason: 'Unlock BharatBox photo backup',
    options: const AuthenticationOptions(biometricOnly: true),
  );

  Future<void> run(Future<void> Function() action) async {
    setState(() { busy = true; message = ''; });
    try {
      await action();
    } catch (e) {
      message = e is http.ClientException
          ? 'Request failed. Check server, login, quota or pending uploads in Drive.'
          : 'Could not continue. Check HTTPS address, device biometrics and photo permissions.';
    } finally {
      if (mounted) setState(() { busy = false; progress = null; });
    }
  }

  Future<void> scan() async {
    password.clear();
    code.clear();
    final origin = await Navigator.push<String>(context, MaterialPageRoute(builder: (_) => const ScanServer()));
    if (!mounted || origin == null) return;
    final accept = await showDialog<bool>(context: context, builder: (dialog) => AlertDialog(
      title: const Text('Confirm your server'),
      content: Text('Compare this address with your computer before signing in.\n\n$origin'),
      actions: [
        TextButton(onPressed: () => Navigator.pop(dialog, false), child: const Text('Cancel')),
        FilledButton(onPressed: () => Navigator.pop(dialog, true), child: const Text('Use server')),
      ],
    ));
    if (mounted && accept == true) {
      server.text = origin;
      message = 'Server selected. Sign in to connect.';
    }
  }

  Future<void> signIn() async {
    serverUri(server.text);
    if (!await verify()) {
      message = 'Biometric verification required.';
      return;
    }
    final next = BackupApi(server.text, http.Client());
    try {
      await next.login(email.text, password.text, code.text.trim());
      api = next;
      locked = WidgetsBinding.instance.lifecycleState != AppLifecycleState.resumed;
    } catch (_) {
      next.client.close();
      rethrow;
    } finally {
      password.clear();
      code.clear();
    }
  }

  Future<void> backup() async {
    final photos = await ImagePicker().pickMultiImage(requestFullMetadata: false);
    if (photos.isEmpty) return;
    if (locked) {
      if (!await verify()) return;
      locked = false;
    }
    for (var i = 0; i < photos.length; i++) {
      if (locked) {
        message = 'Backup stopped after $i photos. Select the remaining photos to continue.';
        return;
      }
      final photo = photos[i];
      await api!.upload(photo.name, await photo.length(), photo.openRead, (fraction) {
        if (mounted) setState(() {
          progress = (i + fraction) / photos.length;
          message = 'Uploading ${i + 1} of ${photos.length}';
        });
      });
    }
    message = 'Saved ${photos.length} photos to Drive.';
  }

  Future<void> signOut() async {
    final current = api!;
    api = null;
    locked = false;
    try {
      await current.logout();
    } catch (_) {
      message = 'Signed out locally. Revoke the session in web settings.';
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('BharatBox'), leading: Padding(
      padding: const EdgeInsets.all(9), child: ClipRRect(borderRadius: BorderRadius.circular(12),
        child: Image.asset('assets/brand.png')))),
    body: SafeArea(child: SingleChildScrollView(padding: const EdgeInsets.all(24), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Container(padding: const EdgeInsets.all(22),
        decoration: BoxDecoration(color: const Color(0xff163b2d), borderRadius: BorderRadius.circular(24)),
        child: const Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(Icons.cloud_upload_outlined, color: Color(0xffb9db99), size: 36),
          SizedBox(height: 16),
          Text('Photo backup', style: TextStyle(color: Colors.white, fontSize: 26, fontWeight: FontWeight.w700)),
          Text('Save selected photos to your own server.', style: TextStyle(color: Color(0xffd5eadf))),
        ])),
      const SizedBox(height: 20),
      if (api == null) ...[
        FilledButton.icon(onPressed: busy ? null : () {
          password.clear();
          code.clear();
          Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const DemoScreen()));
        }, icon: const Icon(Icons.play_circle_outline), label: const Text('Try demo')),
        const SizedBox(height: 8),
        OutlinedButton.icon(onPressed: busy ? null : () => run(scan), icon: const Icon(Icons.qr_code_scanner), label: const Text('Scan server QR')),
        const SizedBox(height: 12),
        const Text('Or enter your HTTPS address. Enable device biometrics before signing in.'),
        for (final field in [(server,'HTTPS server'),(email,'Email'),(password,'Password'),(code,'Two-factor code if enabled')])
          Padding(padding: const EdgeInsets.only(top: 14), child: TextField(controller: field.$1, enabled: !busy, autocorrect: false, enableSuggestions: false,
            obscureText: field.$1 == password || field.$1 == code,
            decoration: InputDecoration(border: const OutlineInputBorder(), labelText: field.$2))),
        const SizedBox(height: 24),
        FilledButton(onPressed: busy ? null : () => run(signIn), child: const Text('Verify and sign in')),
      ] else ...[
        if (locked)
          FilledButton(onPressed: busy ? null : () => run(() async { locked = !await verify(); }),
            child: const Text('Unlock with biometrics'))
        else ...[
          Text('Upload selected images to ${api!.base.origin}. Keep the app open.'),
          FilledButton(onPressed: busy ? null : () => run(backup), child: const Text('Select and back up photos')),
        ],
        TextButton(onPressed: busy ? null : () => run(signOut), child: const Text('Sign out')),
      ],
      if (busy) LinearProgressIndicator(value: locked ? null : progress),
      if (!locked || api == null) Text(message),
    ]))),
  );
}
