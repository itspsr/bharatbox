import 'server_edition.dart';
import 'drop.dart';
import 'dart:io';
import 'dart:async';
import 'brand.dart';
import 'demo.dart';
import 'pocket_screen.dart';
import 'connect.dart';
import 'package:material_ui/material_ui.dart';
import 'package:http/http.dart' as http;
import 'workspace.dart';
import 'package:local_auth/local_auth.dart';
import 'backup.dart';

void main() => runApp(MaterialApp(
  title: 'BharatBox',
  theme: ThemeData(colorSchemeSeed: const Color(0xff147457)),
  darkTheme: ThemeData(colorSchemeSeed: const Color(0xff147457), brightness: Brightness.dark),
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
  Widget build(BuildContext context) => ready ? const BackupScreen() :
      const Scaffold(body:SizedBox.expand(child:BrandScene()));
}

class BackupScreen extends StatefulWidget {
  final http.Client Function()? clientFactory;
  final Future<bool> Function()? authenticate;
  const BackupScreen({super.key,this.clientFactory,this.authenticate});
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
  int step=0;
  Timer? factorTimeout;
  DateTime? factorDeadline;

  void expireFactor() {
    if (!mounted || step!=3) return;
    setState(() {
      reset(2);
      message='Sign-in timed out. Enter your password again.';
    });
  }

  String origin='';
  void reset(int target) {
    factorTimeout?.cancel();
    factorDeadline=null;
    password.clear();
    code.clear();
    message='';
    step=target;
  }

  Future<void> connect() async {
    final client=widget.clientFactory?.call() ?? http.Client();
    try {
      final address=server.text.trim();
      final box=BackupApi(address.contains('://') ? address : 'https://$address',client);
      await box.checkServer();
      if (!mounted) return;
      origin=box.base.origin;
      reset(1);
    } catch (_) {
      message='Could not verify BharatBox. Check HTTPS, PUBLIC_ORIGIN and server version.';
    } finally {
      client.close();
    }
  }
  String message = '';

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    factorTimeout?.cancel();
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
        // The authenticator may be on this phone. Keep only an active,
        // time-limited challenge in memory while switching apps.
        if (step!=3) password.clear();
        code.clear();
      });
    }
  }

  Future<bool> verify() => widget.authenticate?.call() ?? auth.authenticate(
    localizedReason: 'Unlock BharatBox',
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
      if (mounted) setState(() { busy = false; });
    }
  }

  Future<void> scan() async {
    password.clear();
    code.clear();
    final origin = await Navigator.push<String>(context, MaterialPageRoute(builder: (_) => const ScanServer()));
    if (!mounted || origin == null) return;
    if(origin.startsWith('bbdrop:v1:')){
      await Navigator.push<void>(context,MaterialPageRoute(builder:(_)=>PhotoDrop(DropTarget.parse(origin))));
      return;
    }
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
      await connect();
    }
  }

  Future<void> signIn() async {
    if (step==3 && (factorDeadline==null || !DateTime.now().isBefore(factorDeadline!))) {
      expireFactor();
      return;
    }
    if (password.text.isEmpty || (step==3 && code.text.trim().isEmpty)) {
      message='Complete this step to continue.';
      return;
    }
    if (step==2 && !await verify()) {
      message='Biometric verification required.';
      return;
    }
    if (!mounted || password.text.isEmpty) return;
    final next=BackupApi(origin,widget.clientFactory?.call() ?? http.Client());
    try {
      await next.login(email.text,password.text,code.text.trim());
      if (!mounted) {next.client.close();return;}
      if(Platform.isAndroid) await BackupApi.folderChannel.invokeMethod<void>('stop');
      if(!mounted){next.client.close();return;}
      api=next;
      reset(0);
      email.clear();
      locked=WidgetsBinding.instance.lifecycleState!=AppLifecycleState.resumed;
    } on FactorRequired {
      next.client.close();
      if (mounted && password.text.isNotEmpty && step==2) {
        step=3;
        code.clear();
        const window=Duration(seconds:90);
        factorDeadline=DateTime.now().add(window);
        factorTimeout=Timer(window,expireFactor);
      }
    } catch (_) {
      next.client.close();
      if (!mounted) return;
      code.clear();
      message=step==3 ? 'Verification failed. Try a fresh code.' : 'Sign-in failed. Check your credentials and connection.';
    }
  }

  Future<void> signOut() async {
    final current = api!;
    api = null;
    locked = false;
    try {
      try {
        if(Platform.isAndroid) await BackupApi.folderChannel.invokeMethod<void>('stop');
      } finally {await current.logout();}
    } catch (_) {
      message = 'Signed out locally. Revoke the session in web settings.';
    }
  }

  @override
  Widget build(BuildContext context) => api != null ? Workspace(api:api!,
    locked:()=>locked, exit:()=>run(signOut), unlock:() async {
      final ok = await verify();
      if (mounted && ok && WidgetsBinding.instance.lifecycleState == AppLifecycleState.resumed) {
        setState(()=>locked=false);
      }
      return !locked;
    }) : Scaffold(
    appBar:step==0 ? null : AppBar(title:const Text('BharatBox'),leading:
      IconButton(tooltip:'Back',icon:const Icon(Icons.arrow_back),
        onPressed:busy ? null : ()=>setState(()=>reset(step-1)))),
    body:SafeArea(child:Center(child:SingleChildScrollView(padding:const EdgeInsets.all(22),
      child:ConstrainedBox(constraints:const BoxConstraints(maxWidth:470),
        child:Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
          if (step==0) ...[
            if (MediaQuery.viewInsetsOf(context).bottom==0) const BrandScene(compact:true),
            const Text("Ghar ka photo backup · Family Locker",textAlign:TextAlign.center),
            const SizedBox(height:8),
            Wrap(alignment:WrapAlignment.spaceBetween,children:[
              TextButton.icon(onPressed:busy ? null : ()=>Navigator.push(context,
                MaterialPageRoute<void>(builder:(_)=>const DemoScreen())),
                icon:const Icon(Icons.play_circle_outline),label:const Text('Try demo')),
              if(Platform.isAndroid && serverEdition) FilledButton.icon(
                onPressed:busy ? null : ()=>openNativeServer(context),
                icon:const Icon(Icons.dns),label:const Text('Home Server · Overview')),
              if(Platform.isAndroid) TextButton.icon(onPressed:busy ? null : ()=>Navigator.push(context,
                MaterialPageRoute<void>(builder:(_)=>const PocketScreen())),
                icon:const Icon(Icons.wifi),label:const Text('Pocket Server · Personal Cloud')),
              TextButton.icon(onPressed:busy ? null : ()=>run(scan),icon:const Icon(Icons.qr_code_scanner),
                label:const Text('Scan server QR')),
            ]),
            const SizedBox(height:18),
          ],
          Text(['Connect your server','Enter your email','Welcome back','Two-step verification'][step],
            style:Theme.of(context).textTheme.headlineMedium),
          const SizedBox(height:8),
          Text(step==0 ? 'Verify and sign in' : origin),
          if (step==0) const Text('Try demo clears files on exit. Connect your personal server to keep uploads after sign-out.'),
          if (step==3) const Text('Open your authenticator and return within 90 seconds.'),

          if (step>1) Text(email.text.trim()),
          const SizedBox(height:24),
          TextField(key:ValueKey(step),controller:[server,email,password,code][step],
            autocorrect:false,enableSuggestions:false,enabled:!busy,obscureText:step>=2,
            keyboardType:[TextInputType.url,TextInputType.emailAddress,TextInputType.visiblePassword,TextInputType.text][step],
            decoration:InputDecoration(border:const OutlineInputBorder(),
              hintText:step==0 ? 'https://cloud.example.com' : null,
              labelText:['HTTPS server','Email','Password','Two-factor or recovery code'][step]),
            onSubmitted:(_)=>advance()),
          const SizedBox(height:18),
          FilledButton(onPressed:busy ? null : advance,
            child:Text(step<2 ? 'Next' : step==2 ? 'Verify and sign in' : 'Verify code')),
          if (busy) const LinearProgressIndicator(),
          if (message.isNotEmpty) Padding(padding:const EdgeInsets.only(top:14),
            child:Text(message,style:TextStyle(color:Theme.of(context).colorScheme.error))),
          if (step==0) TextButton.icon(icon:const Icon(Icons.help_outline),
            onPressed:busy ? null : help,label:const Text('Where do I get a server?')),
          if (step>0) TextButton(onPressed:busy ? null : ()=>setState(()=>reset(0)),child:const Text('Change server')),
        ]))))),
  );

  void help() {
    showModalBottomSheet<void>(context:context,showDragHandle:true,isScrollControlled:true,
      builder:(sheet)=>SafeArea(child:SingleChildScrollView(padding:const EdgeInsets.fromLTRB(24,0,24,24),
        child:Column(mainAxisSize:MainAxisSize.min,crossAxisAlignment:CrossAxisAlignment.stretch,children:[
          Text('Choose how to start',style:Theme.of(sheet).textTheme.headlineSmall),
          const SizedBox(height:16),
          const Text('On-device demo · No server needed. Files stay in memory until you exit. Originals and saved downloads stay on your phone.'),
          const SizedBox(height:12),
          FilledButton(onPressed:(){
            Navigator.pop(sheet);
            Navigator.push(context,MaterialPageRoute<void>(builder:(_)=>const DemoScreen()));
          },child:const Text('Open demo')),
          const Divider(height:36),
          const Text('Personal server · Persistent storage',style:TextStyle(fontWeight:FontWeight.bold)),
          const SizedBox(height:10),
          const Text('1. On your computer, install BharatBox and set up private HTTPS using this guide.'),
          const SelectableText('https://itspsr.github.io/bharatbox/server.html'),
          const SizedBox(height:12),
          const Text('2. Sign in on your computer. Open Security settings → Connect Android phone.'),
          const SizedBox(height:12),
          const Text('3. Scan the QR and confirm the address before signing in.'),
          const SizedBox(height:12),
          OutlinedButton(onPressed:(){
            Navigator.pop(sheet);
            run(scan);
          },child:const Text('Scan QR')),
        ]))));
  }

  void advance() {
    if (busy) return;
    if (step==0) {run(connect);return;}
    if (step==1) {
      setState(() {
        if (RegExp(r'^[^@\s]+@[^@\s]+$').hasMatch(email.text.trim())) {
          reset(2);
        } else {message='Enter a valid email address.';}
      });
      return;
    }
    run(signIn);
  }
}
