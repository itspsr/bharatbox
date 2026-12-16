import 'dart:io';
import 'dart:typed_data';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/services.dart' show MethodChannel;
import 'package:material_ui/material_ui.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:path_provider/path_provider.dart';
import 'package:qr_flutter/qr_flutter.dart' show QrImageView;
import 'pocket.dart';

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
  bool copyFailed=false;
  String message='';
  bool busy=false,background=false,web=false;
  double? fraction;
  Future<void> endService() async {
    try{await device.invokeMethod<bool>('background',false);}catch(_){}
  }
  void progress(int offset,int size){
    if(mounted)setState(()=>fraction=offset/size);
  }
  int generation=0;
  bool manage=false,watching=false;
  String primary='',mirror='';
  List<Map> drives=[];
  Future<List<Map>> scan() async => await device.invokeListMethod<Map>('volumes')??[];
  Future<int> free() async {
    final current=await scan();
    if(primary==(await getApplicationDocumentsDirectory()).path)return current.first['free'] as int;
    return current.firstWhere((v)=>v['path']==primary)['free'] as int;
  }
  Future<void> refresh([String? chosen]) async {
    final root=await getApplicationDocumentsDirectory();
    final next=await scan();
    if(next.isEmpty)throw StateError('Storage offline');
    next.first['path']=root.path;
    if(!mounted)return;
    drives=next;
    primary=chosen??(primary.isEmpty?root.path:primary);
    if(primary==mirror)mirror='';
    inbox=null;
    files=[];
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

  void stop(){
    generation++;
    inbox?.stop();
    endService();
    setState((){pair=null;fraction=null;message='Receiver stopped';});
  }

  @override
  void dispose(){
    generation++;
    WidgetsBinding.instance.removeObserver(this);
    inbox?.stop();
    endService();
    super.dispose();
  }

  Future<void> run(Future<void> Function() action) async {
    if(busy)return;
    setState((){busy=true;message='';});
    try {await action();}
    catch(_){message='Could not finish. Check Wi-Fi, file size, storage and the receiving phone.';}
    finally {if(mounted)setState(()=>busy=false);}
  }

  Future<void> receive() async {
    copyFailed=false;
    final ticket=++generation;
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
    if(await free()<16777216)throw StateError('Storage full');
    Directory? second;
    if(mirror.isNotEmpty){
      if(mirror!=(await getApplicationDocumentsDirectory()).path&&!(await scan()).any((v)=>v['path']==mirror))throw StateError('Mirror offline');
      second=await Directory('$mirror/pocket').create(recursive:true);
    }
    if(!mounted||ticket!=generation)return;
    final newPair=await inbox!.start(InternetAddress(ip),web:web,manage:manage,batch:true,second:second);
    if(background){
      try{await device.invokeMethod<bool>('background',true);}
      catch(_){await inbox!.stop();message='Background receiver unavailable. Try with the switch off.';return;}
    }
    if(!mounted || ticket!=generation){await inbox!.stop();await endService();return;}
    fraction=null;
    pair=newPair;
  }

  String display(File f)=>pocketName(f);
  Future<void> send([File? existing,bool auto=false]) async {
    final queue=<File>[];
    Directory? folder;
    if(auto){
      final path=await FilePicker.platform.getDirectoryPath();
      if(path==null)return;
      folder=Directory(path);
    }else if(existing==null){
      final choice=await FilePicker.platform.pickFiles(allowMultiple:true);
      if(choice==null)return;
      queue.addAll(choice.files.map((v)=>File(v.path!)));
    }else{queue.add(existing);}
    final name=auto?'Back up photos and videos in ${folder!.path} and subfolders for up to 30 minutes while open?':'${queue.length} selected file(s)';
    if(!mounted)return;
    final target=await Navigator.push<PocketPair>(context,
        MaterialPageRoute(builder:(_)=>const _PairCamera()));
    if(!mounted || target==null)return;
    final confirmed=await showDialog<bool>(context:context,builder:(ctx)=>AlertDialog(
      title:const Text('Send file?'),content:Text('$name\nTo ${target.host} on your local network'),
      actions:[TextButton(onPressed:()=>Navigator.pop(ctx,false),child:const Text('Cancel')),
        FilledButton(onPressed:()=>Navigator.pop(ctx,true),child:const Text('Send'))]));
    if(!mounted || confirmed!=true)return;
    final seen=<String>{};
    final until=DateTime.now().add(const Duration(minutes:30));
    watching=auto;
    var sent=0,skipped=0;
    try{
      do{
        if(!mounted)return;
        setState(()=>message='Sent $sent · skipped $skipped · keep sender open');
        if(folder!=null){
          await for(final file in folder.list(recursive:true,followLinks:false)){
            if(!mounted||!watching||DateTime.now().isAfter(until))return;
            if(file is File&&RegExp(r'\.(jpe?g|png|webp|mp4|mov|heic)$',caseSensitive:false).hasMatch(file.path))queue.add(file);
          }
        }
        for(final file in queue){
          if(!mounted||(auto&&!watching)||DateTime.now().isAfter(until))return;
          final stat=await file.stat();
          if(auto&&DateTime.now().difference(stat.modified).inSeconds<5)continue;
          if(!seen.add('${file.path}:${stat.size}:${stat.modified}'))continue;
          if(stat.size<1||stat.size>pocketLimit){skipped++;continue;}
          await sendPocketFile(target,existing==null?file.uri.pathSegments.last:display(file),file,progress:progress);
          sent++;
          if(mounted)setState((){fraction=null;message='Sent $sent · skipped $skipped';});
        }
        queue.clear();
        for(int i=0;i<15&&watching&&mounted;i++){await Future<void>.delayed(const Duration(seconds:1));}
      }while(watching&&mounted&&DateTime.now().isBefore(until));
      message='Sent $sent · skipped $skipped';
    }catch(_){message='Sent $sent. Check storage access and receiver. Scan again to retry.';}
    finally{watching=false;fraction=null;}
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
    appBar:AppBar(title:const Text('Pocket Server 3.0')),
    body:SafeArea(child:ListView(padding:const EdgeInsets.all(18),children:[
      if(pair==null)...[
        Row(children:[const Expanded(child:Text('Storage Hub')),IconButton(onPressed:busy?null:()=>run(()=>refresh()),icon:const Icon(Icons.refresh),tooltip:'Detect drives')]),
        storage(false),storage(true),
        const Text('App folders are erased on uninstall. Stop transfers and eject USB in Android settings.'),
        SwitchListTile(value:manage,onChanged:busy?null:(v)=>setState((){manage=v;if(v)web=false;}),title:const Text('Browser file access'),subtitle:const Text('Anyone with the link can read the entire selected Pocket inbox and upload. Unencrypted HTTP · trusted Wi-Fi only.')),
        SwitchListTile(value:background,onChanged:busy?null:(v)=>setState(()=>background=v),title:const Text('Background receiver'),subtitle:const Text('Experimental · up to 30 minutes with Android foreground service')),
        if(!manage)SwitchListTile(value:web,onChanged:busy?null:(v)=>setState(()=>web=v),title:const Text('Browser dashboard'),subtitle:const Text('Progress only over local HTTP. Use trusted Wi-Fi.')),
      ],
      Card(color:const Color(0xff103c34),child:Padding(padding:const EdgeInsets.all(20),child:Column(children:[
        const Icon(Icons.wifi_rounded,color:Color(0xffadf6ce),size:42),
        Text(pair==null?'Your local inbox':'Ready to receive',style:const TextStyle(fontSize:24,color:Colors.white)),
        const SizedBox(height:10),
        if(pair==null)...[
          const Text('Use two phones on the same trusted Wi-Fi. Up to 512 MiB per file. Keep the sender open.',style:TextStyle(color:Colors.white),textAlign:TextAlign.center),
          const SizedBox(height:16),
          FilledButton.icon(onPressed:busy||inbox==null?null:()=>run(receive),icon:const Icon(Icons.qr_code),label:const Text('Start receiver')),
          TextButton(onPressed:busy?null:()=>run(()=>send()),child:const Text('Send files',style:TextStyle(color:Colors.white))),
          TextButton(onPressed:watching?()=>setState(()=>watching=false):busy?null:()=>run(()=>send(null,true)),child:Text(watching?'Stop after current file':'Back up media folder',style:const TextStyle(color:Colors.white))),
        ]else...[
          Container(color:Colors.white,child:QrImageView(data:pair!.code,size:210)),
          const SizedBox(height:10),
          const Text('Private QR · multiple files · 30 minutes\nOn your other phone choose Send files. Only show this code to the sender.',textAlign:TextAlign.center,style:TextStyle(color:Colors.white)),
          if(inbox?.dashboard!=null)SelectableText(inbox!.dashboard!,style:const TextStyle(color:Colors.white)),
          FilledButton(onPressed:stop,child:const Text('Stop receiver')),
        ],
      ]))),
      if(busy || fraction!=null)LinearProgressIndicator(value:fraction),
      if(fraction!=null)Text('${(fraction!*100).floor()}% transferred'),
      if(copyFailed)const Text('A second copy failed. Check the primary and second drive before deleting any originals.'),
      if(message.isNotEmpty)Padding(padding:const EdgeInsets.all(12),child:Text(message)),
      Text('Pocket inbox · ${files.length}',style:Theme.of(context).textTheme.titleLarge),
      const Text('Files stay in app storage. Export before uninstalling or clearing app data.'),
      for(final file in files)ListTile(title:Text(display(file)),leading:const Icon(Icons.insert_drive_file_outlined),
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
  bool done=false;
  @override
  Widget build(BuildContext context)=>Scaffold(
    appBar:AppBar(title:const Text('Scan Pocket QR')),
    body:MobileScanner(onDetect:(capture){
      if(done||!mounted)return;
      for(final barcode in capture.barcodes){
        try{
          final pair=PocketPair.parse(barcode.rawValue??'');
          done=true;
          Navigator.pop(context,pair);
          return;
        }on FormatException{continue;}
      }
    }));
}
