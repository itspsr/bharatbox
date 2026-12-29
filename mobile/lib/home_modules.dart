import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart' show MethodChannel;
import 'home_api.dart';

class HomeModules extends StatefulWidget {
  const HomeModules({super.key});
  @override
  State<HomeModules> createState() => _HomeModulesState();
}

class _HomeModulesState extends State<HomeModules> {
  static const device = MethodChannel('bharatbox/pocket');
  final token = TextEditingController();
  HomeApi? api;
  List<HomeModule> rows = [];
  String message = '';
  bool busy = false;

  @override
  void dispose() {
    token.dispose();
    api?.close();
    super.dispose();
  }

  Future<void> launch(String target) async {
    try {
      if (await device.invokeMethod<bool>('companion',target) == true) return;
    } catch (_) {}
    if (mounted) setState(()=>message='Install Homedroid or check your browser.');
  }

  Future<void> refresh([HomeModule? item]) async {
    if (busy) return;
    if (item != null) {
      final ok = await showDialog<bool>(context:context,builder:(c)=>AlertDialog(
        title:Text('${item.action.toUpperCase()} ${homeApps[item.id]}?'),
        content:const Text('This changes Homedroid on this phone. Downloads may use data. Enabled services may be accessible on your LAN. Check logins and allow only trusted devices.'),
        actions:[TextButton(onPressed:()=>Navigator.pop(c,false),child:const Text('Cancel')),
          FilledButton(onPressed:()=>Navigator.pop(c,true),child:const Text('Confirm'))]));
      if (!mounted || ok != true) return;
    }
    setState((){busy=true;message='';});
    try {
      final client = api ??= HomeApi(token.text.trim());
      token.clear();
      if (item != null) await client.change(item);
      rows = await client.list();
      message = item==null ? 'Connected on this phone.' : 'Request accepted. Refresh to check job progress.';
    } on StateError catch(e) {
      message=e.message;
      rows=[];
      api?.close();
      api=null;
    } catch (_) {
      message='Check that Homedroid is running on this phone at port 8800.';
      rows=[];
      api?.close();
      api=null;
    } finally {
      if(mounted) setState(()=>busy=false);
    }
  }

  @override
  Widget build(BuildContext context)=>Scaffold(
    appBar:AppBar(title:const Text('Home server modules')),
    body:SafeArea(child:ListView(padding:const EdgeInsets.all(18),children:[
      const Text('1. Install Homedroid 2.1+ on this phone and start its server. Use a 64-bit device for Jellyfin, Immich and Home Assistant. Storage is separate from the Pocket inbox.'),
      Wrap(spacing:8,children:[
        TextButton(onPressed:()=>launch('release'),child:const Text('Get Homedroid')),
        FilledButton(onPressed:()=>launch('app'),child:const Text('Open Homedroid')),
      ]),
      const Divider(),
      const Text('2. Set up services in the local dashboard. Add only your public key under SSH. SSH and SFTP share the configured port (default 8022). Configure Tailscale or Cloudflare under Modules.'),
      Wrap(spacing:8,children:[
        OutlinedButton(onPressed:()=>launch('ssh'),child:const Text('SSH keys')),
        OutlinedButton(onPressed:()=>launch('modules'),child:const Text('Modules')),
        TextButton(onPressed:()=>launch('settings'),child:const Text('API tokens')),
      ]),
      const Divider(),
      if(api==null)...[
        const Text('3. Optional controls. Verify Homedroid is running before entering an expiring token from Settings. Use read access for status or admin for changes. The token stays in memory on this screen and goes only to 127.0.0.1:8800.'),
        TextField(controller:token,obscureText:true,autocorrect:false,enableSuggestions:false,
          decoration:const InputDecoration(labelText:'Homedroid API token')),
      ],
      Wrap(spacing:8,children:[
        FilledButton(onPressed:busy?null:()=>refresh(),child:Text(api==null?'Connect':'Refresh')),
        if(api!=null)TextButton(onPressed:busy?null:()=>setState((){
          api?.close();api=null;rows=[];message='Disconnected. Homedroid services keep running.';
        }),child:const Text('Disconnect')),
      ]),
      if(busy)const LinearProgressIndicator(),
      if(message.isNotEmpty)Text(message),
      for(final m in rows)Card(child:Padding(padding:const EdgeInsets.all(14),child:Column(
        crossAxisAlignment:CrossAxisAlignment.start,children:[
          Text(homeApps[m.id]!,style:Theme.of(context).textTheme.titleMedium),
          Text(!m.installed?'Not installed':'${m.state}${m.port==null?"":" · port ${m.port}"}'),
          if(['tailscale','tunnel'].contains(m.id))
            TextButton(onPressed:()=>launch('modules'),child:const Text('Configure in Homedroid'))
          else
            OutlinedButton(onPressed:busy?null:()=>refresh(m),child:Text(m.action.toUpperCase())),
        ]))),
    ])));
}
