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

  @override
  void initState(){
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    run(() async {
      final root=await getApplicationDocumentsDirectory();
      final dir=await Directory('${root.path}/pocket').create(recursive:true);
      await cleanPocketTemps(dir);
      if(!mounted)return;
      inbox=PocketInbox(dir,(text){
        if(!mounted)return;
        setState((){
          message=text;
          if(!inbox!.running){pair=null;fraction=null;endService();}
        });
        listFiles();
      },progress:progress,ready:() async=>await device.invokeMethod<bool>('ready')==true);
      await listFiles();
    });
  }

  Future<void> listFiles() async {
    final list=await inbox!.directory.list(followLinks:false).where((f)=>f is File &&
        !f.uri.pathSegments.last.startsWith('.')).cast<File>().toList();
    if(mounted)setState(()=>files=list);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state){
    if(state==AppLifecycleState.paused || state==AppLifecycleState.hidden){
      generation++;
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
    final newPair=await inbox!.start(InternetAddress(ip),web:web);
    if(background){
      try{await device.invokeMethod<bool>('background',true);}
      catch(_){await inbox!.stop();message='Background receiver unavailable. Try with the switch off.';return;}
    }
    if(!mounted || ticket!=generation){await inbox!.stop();await endService();return;}
    fraction=null;
    pair=newPair;
  }

  String display(File f)=>f.uri.pathSegments.last.substring(13);
  Future<void> send([File? existing]) async {
    String name;
    File file;
    if(existing==null){
      final choice=await FilePicker.platform.pickFiles();
      if(choice==null || choice.files.single.path==null)return;
      name=choice.files.single.name;
      file=File(choice.files.single.path!);
    }else{
      name=display(existing);
      file=existing;
    }
    final length=await file.length();
    if(length<1 || length>pocketLimit){message='Choose a non-empty file up to 512 MiB.';return;}
    if(!mounted)return;
    final target=await Navigator.push<PocketPair>(context,
        MaterialPageRoute(builder:(_)=>const _PairCamera()));
    if(!mounted || target==null)return;
    final confirmed=await showDialog<bool>(context:context,builder:(ctx)=>AlertDialog(
      title:const Text('Send file?'),content:Text('$name\nTo ${target.host} on your local network'),
      actions:[TextButton(onPressed:()=>Navigator.pop(ctx,false),child:const Text('Cancel')),
        FilledButton(onPressed:()=>Navigator.pop(ctx,true),child:const Text('Send'))]));
    if(!mounted || confirmed!=true)return;
    setState(()=>message='Checking file and resuming… Keep sender open.');
    try{
      await sendPocketFile(target,name,file,progress:progress);
      message='Receiver confirmed storage.';
    }catch(_){
      message='Check the inbox. To resume, select the same file and scan again.';
    }finally{fraction=null;}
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
    appBar:AppBar(title:const Text('Pocket Server 2.0')),
    body:SafeArea(child:ListView(padding:const EdgeInsets.all(18),children:[
      if(pair==null)...[
        SwitchListTile(value:background,onChanged:busy?null:(v)=>setState(()=>background=v),title:const Text('Background receiver'),subtitle:const Text('Experimental · up to 30 minutes with Android foreground service')),
        SwitchListTile(value:web,onChanged:busy?null:(v)=>setState(()=>web=v),title:const Text('Browser dashboard'),subtitle:const Text('Progress only over local HTTP. Use trusted Wi-Fi.')),
      ],
      Card(color:const Color(0xff103c34),child:Padding(padding:const EdgeInsets.all(20),child:Column(children:[
        const Icon(Icons.wifi_rounded,color:Color(0xffadf6ce),size:42),
        Text(pair==null?'Your local inbox':'Ready to receive',style:const TextStyle(fontSize:24,color:Colors.white)),
        const SizedBox(height:10),
        if(pair==null)...[
          const Text('Use two phones on the same trusted Wi-Fi. Send one sample file up to 512 MiB. Keep the sender open.',style:TextStyle(color:Colors.white),textAlign:TextAlign.center),
          const SizedBox(height:16),
          FilledButton.icon(onPressed:busy||inbox==null?null:()=>run(receive),icon:const Icon(Icons.qr_code),label:const Text('Start receiver')),
          TextButton(onPressed:busy?null:()=>run(()=>send()),child:const Text('Send a file',style:TextStyle(color:Colors.white))),
        ]else...[
          Container(color:Colors.white,child:QrImageView(data:pair!.code,size:210)),
          const SizedBox(height:10),
          const Text('Private QR · one file · 30 minutes\nOn your other phone choose Send a file. Only show this code to the sender.',textAlign:TextAlign.center,style:TextStyle(color:Colors.white)),
          if(inbox?.dashboard!=null)SelectableText(inbox!.dashboard!,style:const TextStyle(color:Colors.white)),
          FilledButton(onPressed:stop,child:const Text('Stop receiver')),
        ],
      ]))),
      if(busy || fraction!=null)LinearProgressIndicator(value:fraction),
      if(fraction!=null)Text('${(fraction!*100).floor()}% transferred'),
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
