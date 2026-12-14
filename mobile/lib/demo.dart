import 'dart:async';
import 'workspace.dart';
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
      if (!mounted) return;
      timer.cancel();
      signedIn = true;
      status = 'Demo sign-in verified.';
    } catch (_) {
      status = 'Check the demo credentials and use the current code.';
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  bool confirming=false;
  Future<void> leave() async {
    if (confirming) return;
    confirming=true;
    final exit=await showDialog<bool>(context:context,builder:(dialog)=>AlertDialog(
      title:const Text('Exit demo?'),
      content:const Text('Temporary files and folders will clear. Originals and saved downloads stay on your phone. Nothing transfers to a personal server.'),
      actions:[
        TextButton(onPressed:()=>Navigator.pop(dialog,false),child:const Text('Stay')),
        FilledButton(onPressed:()=>Navigator.pop(dialog,true),child:const Text('Exit demo')),
      ],
    ));
    confirming=false;
    if (mounted && exit==true) Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    if (signedIn) return PopScope<void>(
      canPop:false,
      onPopInvokedWithResult:(didPop,result){if (!didPop) leave();},
      child:Workspace(api:api,demo:true,locked:()=>false,unlock:() async=>true,exit:leave));

    final otp = client.codeFor(client.step);
    return Scaffold(
      appBar: AppBar(title: const Text('On-device demo')),
      body: SafeArea(child: SingleChildScrollView(padding: const EdgeInsets.all(22),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const Text('Private practice session', style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold)),
          const Text('Starts empty. Use sample files only. No backup or sync. Exit clears demo files and keeps your originals and saved downloads.'),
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
          ],
          Text(status, textAlign: TextAlign.center),
          TextButton(onPressed: () => Navigator.pop(context), child: const Text('Exit demo')),
        ]))),
    );
  }
}
