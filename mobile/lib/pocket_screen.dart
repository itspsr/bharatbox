import 'dart:async';
import 'dart:io';
import 'easy.dart';
import 'server_console.dart';
import 'dart:typed_data';
import 'package:archive/archive.dart';
import 'package:file_picker/file_picker.dart';
import 'package:http/http.dart' as http;
import 'package:flutter/services.dart' show MethodChannel;
import 'package:material_ui/material_ui.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:path_provider/path_provider.dart';
import 'package:qr_flutter/qr_flutter.dart' show QrImageView;
import 'pocket.dart';
import 'media_session.dart';

class PocketScreen extends StatefulWidget {
  const PocketScreen({super.key});
  @override
  State<PocketScreen> createState()=>_PocketScreenState();
}

class _PocketScreenState extends State<PocketScreen> with WidgetsBindingObserver {
  static const device=MethodChannel('bharatbox/pocket');
  PocketInbox? inbox;
  PocketPair? pair;
  List<File> files=[];
  String fileQuery='';
  String fileSort='newest';
  List<File> get visibleFiles{
    final list=files.where((f)=>display(f).toLowerCase().contains(fileQuery.toLowerCase())).toList();
    int size(File f){try{return f.lengthSync();}catch(_){return 0;}}
    DateTime modified(File f){try{return f.lastModifiedSync();}catch(_){return DateTime(1970);}}
    switch(fileSort){
      case 'name': list.sort((a,b)=>display(a).toLowerCase().compareTo(display(b).toLowerCase()));
      case 'size': list.sort((a,b)=>size(b).compareTo(size(a)));
      default: list.sort((a,b)=>modified(b).compareTo(modified(a)));
    }
    return list;
  }
  String fileMeta(File f){
    try{
      final bytes=f.lengthSync();
      final size=bytes>=1073741824?'${(bytes/1073741824).toStringAsFixed(1)} GB':bytes>=1048576?'${(bytes/1048576).toStringAsFixed(1)} MB':bytes>=1024?'${(bytes/1024).toStringAsFixed(0)} KB':'$bytes B';
      final d=f.lastModifiedSync();
      return '$size · ${d.day}/${d.month}/${d.year}';
    }catch(_){return '';}
  }
  bool isImage(File f)=>RegExp(r'\.(jpg|jpeg|png|webp|gif)$',caseSensitive:false).hasMatch(f.path);
  void preview(File f){
    showDialog<void>(context:context,builder:(_)=>AlertDialog(
      title:Text(display(f),maxLines:2,overflow:TextOverflow.ellipsis),
      content:isImage(f)?Image.file(f,fit:BoxFit.contain,errorBuilder:(_,__,___)=>Text(fileMeta(f))):Text(fileMeta(f)),
      actions:[TextButton(onPressed:()=>Navigator.pop(context),child:const Text('Close'))]));
  }
  Uint8List? site;
  Map<String,Uint8List>? siteFiles;
  Map<String,Uint8List> unzipSite(Uint8List bytes){
    final archive=ZipDecoder().decodeBytes(bytes);
    final files=<String,Uint8List>{};
    var total=0;
    for(final entry in archive){
      if(!entry.isFile)continue;
      var name=entry.name.replaceAll('\\','/');
      if(name.split('/').any((part)=>part=='..'||part.startsWith('.')))continue;
      final data=entry.content as List<int>;
      total+=data.length;
      if(files.length>=500||total>33554432)throw StateError('Site ZIP is too large (max 500 files / 32 MiB).');
      files[name]=Uint8List.fromList(data);
    }
    // Strip a single shared root folder, as GitHub archives have.
    if(files.isNotEmpty&&!files.containsKey('index.html')){
      final roots=files.keys.map((k)=>k.split('/').first).toSet();
      if(roots.length==1){
        final root='${roots.first}/';
        final stripped={for(final e in files.entries) e.key.substring(root.length):e.value};
        if(stripped.containsKey('index.html'))return stripped;
      }
    }
    if(!files.containsKey('index.html'))throw StateError('ZIP needs an index.html at its root.');
    return files;
  }
  Future<void> chooseGithubSite() async {
    final controller=TextEditingController();
    final url=await showDialog<String>(context:context,builder:(_)=>AlertDialog(
      title:const Text('Host from GitHub'),
      content:TextField(controller:controller,decoration:const InputDecoration(hintText:'github.com/owner/repo')),
      actions:[TextButton(onPressed:()=>Navigator.pop(context),child:const Text('Cancel')),
        FilledButton(onPressed:()=>Navigator.pop(context,controller.text.trim()),child:const Text('Download'))]));
    if(url==null||url.isEmpty||!mounted)return;
    final match=RegExp(r'github\.com[/:]([\w.-]+)/([\w.-]+?)(?:\.git)?/?$').firstMatch(url);
    if(match==null)throw StateError('Enter a github.com/owner/repo link.');
    for(final branch in ['main','master']){
      final response=await http.get(Uri.parse('https://codeload.github.com/${match[1]}/${match[2]}/zip/refs/heads/$branch'))
          .timeout(const Duration(seconds:60));
      if(response.statusCode==200){
        siteFiles=unzipSite(response.bodyBytes);
        site=null;manage=web=extended=false;
        return;
      }
    }
    throw StateError('Could not download that repo (public main/master only).');
  }
  Future<void> choosePage() async {
    final result = await FilePicker.platform.pickFiles(type:FileType.custom,allowedExtensions:['html','htm','zip']);
    final file = result?.files.single;
    if (file == null || !mounted) return;
    if (file.path == null || file.size < 1 || file.size > 33554432) {
      throw StateError('Select an HTML file up to 4 MiB or a site ZIP up to 32 MiB.');
    }
    final bytes = await File(file.path!).readAsBytes();
    if (!mounted) return;
    if (file.extension?.toLowerCase() == 'zip') {
      siteFiles = unzipSite(bytes);
      site = null;
    } else {
      if (bytes.length > 4194304) throw StateError('HTML file is over 4 MiB.');
      site = bytes;
      siteFiles = null;
    }
    manage = web = extended = false;
  }
  bool copyFailed=false;
  String message='';
  bool busy=false,background=false,web=false,stopping=false;
  double? fraction;
  final sampler = PocketVitals();
  Map<String,String> readings = {};
  Map<String,dynamic>? health;
  DateTime? receiverStarted;
  Future<void> endService() async {
    try{await device.invokeMethod<bool>('background',false);}catch(_){}
  }
  void progress(int offset,int size){
    if(mounted)setState(()=>fraction=offset/size);
  }
  int generation=0;
  static const media=MethodChannel('bharatbox/folder');
  Timer? detection;
  String language='EN';
  bool manual=false,checking=false;
  String signature='';
  bool manage=false,watching=false,extended=false;
  String dashboardPassword='',viewerPassword='';
  Duration get window=>pocketWindow(extended:extended,browser:web||manage||site!=null||siteFiles!=null);
  String primary='',mirror='';
  List<Map> drives=[];
  Future<List<Map>> scan() async => await device.invokeListMethod<Map>('volumes')??[];
  Future<int> free() async {
    final current=await scan();
    if(primary==(await getApplicationDocumentsDirectory()).path)return current.first['free'] as int;
    return current.firstWhere((v)=>v['path']==primary)['free'] as int;
  }
  Future<void> detect() async {
    if(!mounted||checking||stopping)return;
    checking=true;
    try{
      final nextHealth=await device.invokeMapMethod<String,dynamic>('health');
      if(!mounted)return;
      setState(()=>health=nextHealth);
      final activePair=pair;
      if(activePair!=null){
        if(nextHealth?['ready']!=true){
          await stop('Receiver stopped safely: low battery or high temperature. Check this phone.');
          return;
        }
        if(background && nextHealth?['serviceRunning']!=true &&
            receiverStarted!=null&&DateTime.now().difference(receiverStarted!).inSeconds>=5){
          await stop('Background service stopped. Reopen the receiver to continue.');
          return;
        }
        if(await device.invokeMethod<String>('wifi')!=activePair.host){
          await stop('Wi-Fi address changed. Reconnect and scan a new QR to resume.');
          return;
        }
        try{
          final remaining = await free();
          if (mounted && pair == activePair && nextHealth != null) {
            final values = sampler.sample(nextHealth, freeBytes: remaining);
            inbox?.updateVitals(values);
            setState(() => readings = values);
          }
          if(remaining<16777216)throw StateError('Storage low');
        }catch(_){
          if(pair==activePair)await stop('Storage disconnected or low. Reconnect the selected drive to resume.');
        }
        return;
      }
      if(busy||WidgetsBinding.instance.lifecycleState!=AppLifecycleState.resumed)return;
      final next=await scan();
      if(mounted&&!busy&&pair==null&&next.skip(1).map((v)=>v['path']).join('|')!=signature){
        await run(()=>refresh());
      }
    }catch(_){ /* The refresh button remains available. */ }
    finally{checking=false;}
  }
  Future<void> refresh([String? chosen]) async {
    final root=await getApplicationDocumentsDirectory();
    final next=await scan();
    if(next.isEmpty)throw StateError('Storage offline');
    next.first['path']=root.path;
    if(!mounted)return;
    drives=next;
    signature=next.skip(1).map((v)=>v['path']).join('|');
    if(chosen!=null)manual=true;
    primary=chosen??chooseStorage(next.map((v)=>v['path'] as String).toList(),primary,manual);
    if(primary==mirror)mirror='';
    inbox=null;
    files=[];
    if(primary.isEmpty){message='Choose which drive should receive your files.';return;}
    if(!drives.any((v)=>v['path']==primary)){message='Drive offline. Reconnect or select storage.';return;}
    final dir=await Directory('$primary/pocket').create(recursive:true);
    await cleanPocketTemps(dir);
    if(!mounted)return;
    inbox=PocketInbox(dir,(text){
      if(!mounted||inbox==null)return;
      setState((){
        if(text.contains('Second copy failed'))copyFailed=true;
        message=text;
        if(!inbox!.running){pair=null;fraction=null;endService();}
      });
      listFiles();
    },progress:progress,space:free,ready:() async=>await free()>16777216&&await device.invokeMethod<bool>('ready')==true);
    await listFiles();
  }
  String label(Map v)=>"${v['name']} · ${(v['free']/1073741824).toStringAsFixed(1)} / ${(v['total']/1073741824).toStringAsFixed(1)} GiB free";
  Widget storage(bool copy)=>PopupMenuButton<String>(
    enabled:!busy,
    onSelected:(path){
      if(copy){setState(()=>mirror=path);}else{run(()=>refresh(path));}
    },
    itemBuilder:(_)=>[
      if(copy)const PopupMenuItem(value:'',child:Text('Off')),
      for(final v in drives)if(!copy||v['path']!=primary)PopupMenuItem<String>(value:v['path'],child:Text(label(v)))
    ],
    child:ListTile(leading:Icon(copy?Icons.copy:Icons.storage),title:Text(copy?'Verified second copy':'Storage location'),
      subtitle:Text(drives.where((v)=>v['path']==(copy?mirror:primary)).map(label).firstOrNull??(copy&&mirror.isEmpty?'Off':'Offline')),
      trailing:const Icon(Icons.expand_more)));

  @override
  void initState(){
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    run(()=>refresh());
    detection=Timer.periodic(const Duration(seconds:4),(_)=>detect());
  }

  Future<void> listFiles() async {
    try{
    final list=await inbox!.directory.list(recursive:true,followLinks:false).where((f)=>f is File &&
        !f.uri.pathSegments.last.startsWith('.')).cast<File>().toList();
    if(mounted)setState(()=>files=list);
    }catch(_){if(mounted)setState((){files=[];message='Check storage connection';});}
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state){
    if(state==AppLifecycleState.resumed&&pair==null&&!busy&&mounted){run(()=>refresh());}
    if(state==AppLifecycleState.paused || state==AppLifecycleState.hidden){
      generation++;
      watching=false;
      if(pair!=null&&!background)stop();
    }
  }

  Future<void> stop([String reason='Receiver stopped']) async {
    if(stopping)return;
    generation++;
    if(mounted)setState(()=>stopping=true);
    try{
      await inbox?.stop();
      await endService();
    }finally{
      if(mounted)setState((){pair=null;fraction=null;message=reason;stopping=false;});
    }
  }

  @override
  void dispose(){
    generation++;
    detection?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    inbox?.stop();
    endService();
    super.dispose();
  }

  Future<void> run(Future<void> Function() action) async {
    if(busy)return;
    setState((){busy=true;message='';});
    try {await action();}
    on StateError catch(e){message=e.message;}
    on FileSystemException{message='Check that the selected drive is connected and writable.';}
    catch(_){message='Could not finish. Check Wi-Fi, file size, storage and the receiving phone.';}
    finally {if(mounted)setState(()=>busy=false);}
  }

  Future<void> receive() async {
    copyFailed=false;
    final ticket=++generation;
    if(primary==(await getApplicationDocumentsDirectory()).path&&!manual){
      if(!mounted||ticket!=generation)return;
      final approved=await showDialog<bool>(context:context,builder:(ctx)=>AlertDialog(
        title:const Text('Use phone storage?'),
        content:const Text('No removable drive is selected. New files will be saved to this app on the phone and erased if you uninstall it.'),
        actions:[TextButton(onPressed:()=>Navigator.pop(ctx,false),child:const Text('Cancel')),
          FilledButton(onPressed:()=>Navigator.pop(ctx,true),child:const Text('Use phone storage'))]));
      if(approved!=true||!mounted||ticket!=generation)return;
    }
    final ip=await device.invokeMethod<String>('wifi');
    if(ip==null || !localAddress(ip)){
      message='Connect to a private Wi-Fi network first.';
      return;
    }
    if(await device.invokeMethod<bool>('ready')!=true){
      message='Check battery, temperature and available storage.';
      return;
    }
    if(!mounted || ticket!=generation)return;
    if(!manual&&signature!=(await scan()).skip(1).map((v)=>v['path']).join('|')){
      await refresh();
      message='Storage changed. Check the selected drive and tap Create Personal Cloud again.';
      return;
    }
    await checkStorage(inbox!.directory,await free());
    Directory? second;
    if(mirror.isNotEmpty){
      if(mirror!=(await getApplicationDocumentsDirectory()).path&&!(await scan()).any((v)=>v['path']==mirror))throw StateError('Reconnect the second drive or turn off Verified second copy.');
      second=await Directory('$mirror/pocket').create(recursive:true);
      await checkStorage(second,drives.firstWhere((v)=>v['path']==mirror)['free'] as int);
    }
    if(!mounted||ticket!=generation)return;
    readings = {};
    final newPair=await inbox!.start(InternetAddress(ip),duration:window,web:web,manage:manage,site:site,siteFiles:siteFiles,batch:true,second:second,password:dashboardPassword,viewer:viewerPassword);
    if(background){
      try{await device.invokeMethod<bool>('background',window.inMinutes>30?'extended':true);}
      catch(_){await inbox!.stop();message='Background receiver unavailable. Try with the switch off.';return;}
    }
    if(!mounted || ticket!=generation){await inbox!.stop();await endService();return;}
    fraction=null;
    pair=newPair;
    site=null;
    receiverStarted=DateTime.now();
  }

  String display(File f)=>pocketName(f);
  Future<PocketPair?> scanCode()=>Navigator.push<PocketPair>(context,
      MaterialPageRoute(builder:(_)=>const _PairCamera()));

  Future<void> automatic() async {
    final target=await scanCode();
    if(!mounted||target==null)return;
    try{await chooseMedia(target);}
    finally{if(Platform.isAndroid)await media.invokeMethod<void>('pocketClose');}
  }

  Future<void> chooseMedia(PocketPair target) async {
    final path=Platform.isAndroid?await media.invokeMethod<String>('pocketChoose'):await FilePicker.platform.getDirectoryPath();
    if(!mounted||path==null)return;
    final folder=Directory(path);
    if(!Platform.isAndroid&&!await folder.exists()){message='Choose a readable media folder.';return;}
    if(!mounted)return;
    final approved=await showDialog<bool>(context:context,builder:(ctx)=>AlertDialog(
      title:const Text('Start automatic backup?'),
      content:Text('Send photos and videos from $path and subfolders to ${target.host} on this Wi-Fi. Keep both phones open. Check for up to ${window.inMinutes} minutes, until the receiver stops. Each file must be smaller than 4 GiB. The sender needs temporary space for one file. Identical new Pocket copies with the same name are verified and reused. Earlier library files may still create duplicates.'),
      actions:[TextButton(onPressed:()=>Navigator.pop(ctx,false),child:const Text('Cancel')),
        FilledButton(onPressed:()=>Navigator.pop(ctx,true),child:const Text('Start backup'))]));
    if(!mounted||approved!=true)return;
    setState(()=>watching=true);
    final session=MediaSession(folder,target,DateTime.now().add(window),
        ()=>mounted&&watching,progress:progress);
    try{
      while(session.running){
        setState(()=>message='Checking for new media · ${session.summary}');
        if(Platform.isAndroid){
          final rows=await media.invokeListMethod<Map>('pocketScan');
          if(rows==null)throw StateError('Folder unavailable');
          await session.backupSelected(rows,(id) async=>File((await media.invokeMethod<String>('pocketStage',id))!));
        }else{
          await session.scan();
        }
        if(!mounted)return;
        setState((){fraction=null;message='${session.summary} · Checking every 15 seconds';});
        for(var i=0;i<15&&session.running;i++){
          await Future<void>.delayed(const Duration(seconds:1));
        }
      }
      message='Backup stopped · ${session.summary}';
    }catch(_){
      message='${session.summary}. Check local folder access, phone space and Wi-Fi. Scan again to retry.';
    }finally{watching=false;fraction=null;}
  }

  Future<void> send([File? existing]) async {
    final queue=<File>[];
    if(existing==null){
      final choice=await FilePicker.platform.pickFiles(allowMultiple:true);
      if(choice==null)return;
      queue.addAll(choice.files.map((v)=>File(v.path!)));
    }else{queue.add(existing);}
    final name='${queue.length} selected file(s)';
    if(!mounted)return;
    final target=await scanCode();
    if(!mounted || target==null)return;
    final confirmed=await showDialog<bool>(context:context,builder:(ctx)=>AlertDialog(
      title:const Text('Send file?'),content:Text('$name\nTo ${target.host} on your local network'),
      actions:[TextButton(onPressed:()=>Navigator.pop(ctx,false),child:const Text('Cancel')),
        FilledButton(onPressed:()=>Navigator.pop(ctx,true),child:const Text('Send'))]));
    if(!mounted || confirmed!=true)return;
    var sent=0,skipped=0;
    try{
      for(final file in queue){
        if(!mounted)return;
        final size=await file.length();
        if(size<1||size>pocketLimit){skipped++;continue;}
        await sendPocketFile(target,existing==null?file.uri.pathSegments.last:display(file),file,progress:progress);
        sent++;
      }
      message='Sent $sent · skipped $skipped';
    }catch(_){message='Sent $sent. Check storage access and receiver. Scan again to retry.';}
    finally{fraction=null;}
  }

  Future<void> exportCopy(File file) async {
    const downloads=MethodChannel('bharatbox/download');
    if(await downloads.invokeMethod<bool>('start',display(file))==true){
      try{
        await for(final chunk in file.openRead()){
          await downloads.invokeMethod<bool>('append',Uint8List.fromList(chunk));
        }
        await downloads.invokeMethod<bool>('finish');
        message='Saved to Downloads';
      }catch(_){await downloads.invokeMethod<bool>('abort');rethrow;}
      return;
    }
    if(await file.length()>8*1024*1024){message='Export above 8 MiB requires Android 10+. You can resend instead.';return;}
    final path=await FilePicker.platform.saveFile(fileName:display(file),bytes:await file.readAsBytes());
    message=path==null?'Export cancelled':'Copy saved';
  }

  Future<void> remove(File file) async {
    final ok=await showDialog<bool>(context:context,builder:(ctx)=>AlertDialog(
      title:const Text('Delete inbox copy?'),content:Text('This permanently removes ${display(file)} from Pocket.'),
      actions:[TextButton(onPressed:()=>Navigator.pop(ctx,false),child:const Text('Cancel')),
        TextButton(onPressed:()=>Navigator.pop(ctx,true),child:const Text('Delete'))]));
    if(ok==true){await file.delete();await listFiles();}
  }

  @override
  Widget build(BuildContext context)=>Scaffold(
    appBar:AppBar(title:const Text('Pocket Server')),
    body:SafeArea(child:ListView(padding:const EdgeInsets.all(18),children:[
      if(pair==null)...[
        if(!watching)...[
          Wrap(spacing:8,children:[for(final code in ['EN','हिन्दी','বাংলা'])
            ChoiceChip(label:Text(code),selected:language==code,onSelected:(_)=>setState(()=>language=code))]),
          Padding(padding:const EdgeInsets.symmetric(vertical:12),child:Text(language=='हिन्दी'?
            'पुराने फ़ोन में ड्राइव लगाएँ। नाम जाँचकर Create Personal Cloud दबाएँ। दूसरे फ़ोन पर QR स्कैन करें, फ़ोल्डर चुनें और Start backup दबाएँ। दोनों फ़ोन एक ही वाई-फ़ाई पर रखें।':
            language=='বাংলা'?'পুরনো ফোনে ড্রাইভ লাগান। নাম দেখে Create Personal Cloud চাপুন। অন্য ফোনে QR স্ক্যান করে ফোল্ডার বাছুন এবং Start backup চাপুন। দুই ফোন একই ওয়াই-ফাইয়ে রাখুন।':
            'Connect a drive to the spare phone. Check its name, then choose Create Personal Cloud. Scan the QR on your everyday phone.')),
          ExpansionTile(title:const Text('Set up a spare phone in five steps'),children:[
            const ListTile(leading:Text('1'),title:Text('Use this phone as storage'),
              subtitle:Text('Connect both phones to the same private Wi-Fi. Keep the spare phone cool and charged.')),
            ListTile(leading:const Text('2'),title:const Text('Choose a drive below'),
              subtitle:Text(drives.where((v)=>v['path']==primary).map(label).firstOrNull??'Connect a drive and tap Detect drives.')),
            const ListTile(leading:Text('3'),title:Text('Tap Create Personal Cloud'),
              subtitle:Text('Check the drive name first. A new QR appears for this session.')),
            const ListTile(leading:Text('4'),title:Text('Pair your everyday phone'),
              subtitle:Text('Open Pocket Server there. Tap Send files, choose one test photo, scan the QR and confirm.')),
            const ListTile(leading:Text('5'),title:Text('Check the photo'),
              subtitle:Text('Stop the receiver, export the test photo from Pocket inbox and open it. Keep the original. Then start again and scan for automatic backup.')),
          ]),
          if(message.isNotEmpty)Text(message),
          Text('Back up this phone',style:Theme.of(context).textTheme.titleLarge),
          const Text('On the same Wi-Fi, scan the other phone’s Pocket QR and choose a media folder.'),
          const SizedBox(height:10),
          FilledButton.icon(onPressed:busy?null:()=>run(automatic),icon:const Icon(Icons.qr_code),label:const Text('Scan QR for automatic backup')),
          const SizedBox(height:20),
          Text('Use this phone as storage',style:Theme.of(context).textTheme.titleLarge),
        Row(children:[const Expanded(child:Text('Storage Hub')),IconButton(onPressed:busy?null:()=>run(()=>refresh()),icon:const Icon(Icons.refresh),tooltip:'Detect drives')]),
        storage(false),
        if(drives.length==1)const Text('Phone storage selected. For USB, connect a powered drive and wait for its name before starting.'),
        if(drives.length>1)storage(true),
        const Text('App folders are erased on uninstall. Stop transfers and eject USB in Android settings.'),
        ListTile(leading:const Icon(Icons.monitor_heart_outlined),title:const Text('Server Console'),
          subtitle:const Text('Overview, built-in services and settings — made by BharatBox'),
          trailing:const Icon(Icons.chevron_right),
          onTap:busy?null:()=>Navigator.push<void>(context,MaterialPageRoute(builder:(_)=>const ServerConsole()))),
        ListTile(leading:const Icon(Icons.web),title:Text(site==null&&siteFiles==null?'Host a local website':'Site ready · tap Create Personal Cloud'),
          subtitle:const Text('Choose an HTML file, a site ZIP with index.html, or host a public GitHub repo. Private link over unencrypted Wi-Fi for 30 minutes.'),
          onTap:busy?null:()=>run(choosePage),
          trailing:site==null&&siteFiles==null?null:IconButton(icon:const Icon(Icons.close),onPressed:busy?null:()=>setState((){site=null;siteFiles=null;}))),
        ListTile(leading:const Icon(Icons.code),title:const Text('Host from GitHub'),
          subtitle:const Text('Download a public repo and serve its static site from this phone.'),
          onTap:busy?null:()=>run(chooseGithubSite)),
        FilledButton.icon(onPressed:busy||stopping||inbox==null?null:()=>run(receive),icon:const Icon(Icons.wifi),label:const Text('Create Personal Cloud')),
        if(site==null&&siteFiles==null)ExpansionTile(title:const Text('Optional browser and background access'),children:[
        if(!manage&&!web)SwitchListTile(value:extended,onChanged:busy?null:(v)=>setState(()=>extended=v),
          title:const Text('Two-hour QR session'),
          subtitle:const Text('Turn on on both phones for longer backups. Anyone with this QR can send files until you stop. Browser access stays limited to 30 minutes.')),
        SwitchListTile(value:manage,onChanged:busy?null:(v)=>setState((){manage=v;if(v){web=false;extended=false;}}),title:const Text('Browser file access'),subtitle:const Text('Anyone with the link can see phone vitals, read the entire selected Pocket inbox and upload. Unencrypted HTTP · trusted Wi-Fi only.')),
        SwitchListTile(value:background,onChanged:busy?null:(v)=>setState(()=>background=v),title:const Text('Background receiver'),subtitle:Text('Keep receiving with the screen off for up to ${window.inMinutes} minutes. Uses extra battery. Android may stop it earlier.')),
        if(manage||web)...[
        TextField(obscureText:true,decoration:const InputDecoration(labelText:'Dashboard password (user: owner)',hintText:'Leave empty for private-link only'),
          onChanged:(v)=>dashboardPassword=v),
        TextField(obscureText:true,decoration:const InputDecoration(labelText:'Viewer password (user: viewer, read-only)',hintText:'Viewer can browse and download, never upload'),
          onChanged:(v)=>viewerPassword=v),
        ],
        if(!manage)SwitchListTile(value:web,onChanged:busy?null:(v)=>setState((){web=v;if(v)extended=false;}),title:const Text('Browser dashboard'),subtitle:const Text('Share live phone vitals and transfer progress over unencrypted HTTP. Trusted Wi-Fi only.')),
        ]),
        ]else ...[
          Text('Automatic backup',style:Theme.of(context).textTheme.titleLarge),
          const Text('Keep this phone open. New photos and videos are checked every 15 seconds.'),
          FilledButton(onPressed:()=>setState(()=>watching=false),child:const Text('Stop after current file')),
        ],
      ],
      if(!watching)Card(color:const Color(0xff103c34),child:Padding(padding:const EdgeInsets.all(20),child:Column(children:[
        const Icon(Icons.wifi_rounded,color:Color(0xffadf6ce),size:42),
        Text(pair==null?'Your local inbox':'Ready to receive',style:const TextStyle(fontSize:24,color:Colors.white)),
        const SizedBox(height:10),
        if(pair==null)...[
          const Text('Use two phones on the same trusted Wi-Fi. QR files must be smaller than 4 GiB. Keep the sender open.',style:TextStyle(color:Colors.white),textAlign:TextAlign.center),
          const SizedBox(height:16),
          TextButton(onPressed:busy?null:()=>run(()=>send()),child:const Text('Send files',style:TextStyle(color:Colors.white))),
        ]else...[
          Text(drives.where((v)=>v['path']==primary).map(label).firstOrNull??'Check storage',style:const TextStyle(color:Colors.white)),
          Container(color:Colors.white,child:QrImageView(data:pair!.code,size:210)),
          const SizedBox(height:10),
          Text('Private QR · multiple files · ${window.inMinutes} minutes\nOn the other phone choose Scan QR for automatic backup or Send files. Keep this code private.',textAlign:TextAlign.center,style:const TextStyle(color:Colors.white)),
          if(inbox?.dashboard!=null)SelectableText(inbox!.dashboard!,style:const TextStyle(color:Colors.white)),
          if(manage&&inbox!=null)SelectableText('API token: ${inbox!.apiToken}\nMCP: ${inbox!.dashboard}/mcp',style:const TextStyle(color:Colors.white70,fontSize:12)),
          if(inbox!=null&&inbox!.accessLog.isNotEmpty)Text('Recent access:\n${inbox!.accessLog.take(5).join('\n')}',style:const TextStyle(color:Colors.white70,fontSize:12)),
          FilledButton(onPressed:stopping?null:()=>stop(),child:const Text('Stop receiver')),
        ],
      ]))),
      if(health!=null)Text('Battery: '+(health!['percent']==null?'Unknown':"${health!['percent']}%")+' · '+
        (health!['charging']==true?'Charging':'Not charging')+' · '+
        (health!['temperature']==null?'Temperature unavailable':"${health!['temperature']}°C"),
        style:Theme.of(context).textTheme.bodySmall),
      if(pair!=null && readings.isNotEmpty)
        Wrap(spacing:12,runSpacing:6,children:[
          for(final item in readings.entries.skip(2))
            Text('${item.key} · ${item.value}',style:Theme.of(context).textTheme.bodySmall),
        ]),
      if(health?['overheating']==true)const Text('Phone temperature is high. Allow it to cool before starting the receiver.'),
      if(busy || fraction!=null)LinearProgressIndicator(value:fraction),
      if(fraction!=null)Text('${(fraction!*100).floor()}% transferred'),
      if(copyFailed)const Text('A second copy failed. Check the primary and second drive before deleting any originals.'),
      if(message.isNotEmpty&&(watching||pair!=null))Padding(padding:const EdgeInsets.all(12),child:Text(message)),
      Text('Pocket inbox · ${visibleFiles.length}/${files.length}',style:Theme.of(context).textTheme.titleLarge),
      const Text('Files stay in app storage. Export before uninstalling or clearing app data.'),
      TextField(decoration:const InputDecoration(prefixIcon:Icon(Icons.search),hintText:'Search files'),
        onChanged:(v)=>setState(()=>fileQuery=v)),
      Wrap(spacing:8,children:[
        ChoiceChip(label:const Text('Newest'),selected:fileSort=='newest',onSelected:(_)=>setState(()=>fileSort='newest')),
        ChoiceChip(label:const Text('Name'),selected:fileSort=='name',onSelected:(_)=>setState(()=>fileSort='name')),
        ChoiceChip(label:const Text('Largest'),selected:fileSort=='size',onSelected:(_)=>setState(()=>fileSort='size')),
      ]),
      for(final file in visibleFiles)ListTile(title:Text(display(file)),subtitle:Text(fileMeta(file)),
        onTap:()=>preview(file),
        leading:isImage(file)?ClipRRect(borderRadius:BorderRadius.circular(8),
          child:Image.file(file,width:48,height:48,fit:BoxFit.cover,cacheWidth:96,
            errorBuilder:(_,__,___)=>const Icon(Icons.image_outlined)))
          :const Icon(Icons.insert_drive_file_outlined),
        trailing:PopupMenuButton<String>(enabled:!busy&&pair==null,
          onSelected:(v)=>run(()=>v=='save'?exportCopy(file):v=='send'?send(file):remove(file)),
          itemBuilder:(_)=>const [
            PopupMenuItem(value:'save',child:Text('Export copy')),
            PopupMenuItem(value:'send',child:Text('Send to another phone')),
            PopupMenuItem(value:'remove',child:Text('Delete inbox copy')),
          ])),
    ])));

}

class _PairCamera extends StatefulWidget {
  const _PairCamera();
  @override
  State<_PairCamera> createState()=>_PairCameraState();
}

class _PairCameraState extends State<_PairCamera> {
  bool done=false,invalid=false;
  @override
  Widget build(BuildContext context)=>Scaffold(
    appBar:AppBar(title:Text(invalid?'Use a Pocket Server QR':'Scan Pocket QR')),
    body:MobileScanner(onDetect:(capture){
      if(done||!mounted)return;
      for(final barcode in capture.barcodes){
        try{
          final pair=PocketPair.parse(barcode.rawValue??'');
          done=true;
          Navigator.pop(context,pair);
          return;
        }on FormatException{if(!invalid&&mounted)setState(()=>invalid=true);continue;}
      }
    }));
}
