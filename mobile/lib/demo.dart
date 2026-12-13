import 'dart:async';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'backup.dart';
import 'demo_client.dart';

class DemoScreen extends StatefulWidget {
  const DemoScreen({super.key});
  @override
  State<DemoScreen> createState() => _DemoState();
}

class _DemoState extends State<DemoScreen> {
  final client = DemoClient();
  late final api = BackupApi(DemoClient.origin, client);
  final email = TextEditingController(text: DemoClient.email);
  late final password = TextEditingController(text: client.password);
  final code = TextEditingController();
  bool signedIn = false;
  bool busy = false;
  String status = '';
  late final Timer timer;

  @override
  void initState() {
    super.initState();
    timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted && !signedIn) setState(() {});
    });
  }

  @override
  void dispose() {
    timer.cancel();
    client.close();
    email.dispose();
    password.dispose();
    code.dispose();
    super.dispose();
  }

  Future<void> login() async {
    setState(() => busy = true);
    try {
      await api.login(email.text, password.text, code.text.trim());
      signedIn = true;
      status = 'Demo sign-in verified.';
    } catch (_) {
      status = 'Check the demo credentials and use the current code.';
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> preview() async {
    setState(() { busy = true; status = ''; });
    try {
      final photo = await ImagePicker().pickImage(source: ImageSource.gallery, requestFullMetadata: false);
      if (photo == null || !mounted) return;
      final size = await photo.length();
      if (size > DemoClient.limit) {
        status = 'Choose a photo up to 12 MiB.';
        return;
      }
      await api.upload(photo.name, size, photo.openRead, (fraction) {
        if (mounted) setState(() => status = 'Reading locally ${(fraction * 100).round()}%');
      });
      status = 'Local preview only. No server backup was made.';
    } catch (_) {
      status = 'Unable to preview this photo.';
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final otp = client.codeFor(client.step);
    return Scaffold(
      appBar: AppBar(title: const Text('On-device demo')),
      body: SafeArea(child: SingleChildScrollView(padding: const EdgeInsets.all(22),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const Text('Private practice session', style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold)),
          const Text('No server connection. Use sample photos only. Leaving the demo clears the session.'),
          const SizedBox(height: 16),
          if (!signedIn) ...[
            const Text('Demo credentials are filled in. Never enter your real password here.'),
            for (final field in [(email, 'Demo email'), (password, 'Demo password')])
              TextField(readOnly: true, controller: field.$1, decoration: InputDecoration(labelText: field.$2)),
            const SizedBox(height: 16),
            Card(child: Padding(padding: const EdgeInsets.all(14), child: Column(children: [
              const Text('Practice two-factor code'),
              Text(otp, style: const TextStyle(fontSize: 32, letterSpacing: 6, fontWeight: FontWeight.bold)),
              Text('Refreshes in ${30 - DateTime.now().second % 30}s'),
              TextButton(onPressed: () => code.text = client.codeFor(client.step), child: const Text('Use current code')),
            ]))),
            TextField(controller: code, keyboardType: TextInputType.number, maxLength: 6,
              decoration: const InputDecoration(labelText: 'Six-digit code')),
            FilledButton(onPressed: busy ? null : login, child: const Text('Verify demo sign-in')),
          ] else ...[
            const Text(DemoClient.email),
            FilledButton(onPressed: busy ? null : preview, child: const Text('Preview a photo')),
            if (client.photo != null) Image.memory(client.photo!, height: 220, cacheWidth: 720,
              errorBuilder: (context, error, stack) => const Text('Unsupported image format')),
          ],
          Text(status, textAlign: TextAlign.center),
          TextButton(onPressed: () => Navigator.pop(context), child: const Text('Exit demo')),
        ]))),
    );
  }
}
