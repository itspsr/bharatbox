import 'dart:io';
import 'package:flutter/services.dart' show MethodChannel, Clipboard, ClipboardData;
import 'dart:typed_data';
import 'package:file_picker/file_picker.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'backup.dart';

class Workspace extends StatefulWidget {
  final BackupApi api;
  final bool demo;
  final bool Function() locked;
  final Future<bool> Function() unlock;
  final VoidCallback exit;
  const Workspace({super.key, required this.api, required this.locked,
    required this.unlock, required this.exit, this.demo=false});
  @override
  State<Workspace> createState() => _WorkspaceState();
}

class _WorkspaceState extends State<Workspace> {
  final path = <Map>[];
  final search = TextEditingController();
  final folder = TextEditingController();
  List<Map> rows = [];
  int? quota;
  int used=0;
  static const disk=MethodChannel('bharatbox/download');

  String space(int bytes) => bytes>=1073741824 ?
    '${(bytes/1073741824).toStringAsFixed(2)} GiB' :
    '${(bytes/1048576).toStringAsFixed(1)} MiB';
  bool photos = false, busy = false, creating = false;
  String message = '';
  double? progress;
  String? get parent => path.isEmpty ? null : path.last['id'];

  @override
  void initState() {
    super.initState();
    if (!widget.locked()) run(refresh);
  }

  @override
  void dispose() {
    search.dispose();
    folder.dispose();
    super.dispose();
  }

  Future<void> refresh() async {
    final results=await Future.wait<Object>([
      widget.api.list(parent,photos:photos),
      if (!widget.demo) widget.api.account(),
    ]);
    final items=results.first as List<Map>;
    if (!widget.demo) {
      final account=results.last as Map;
      quota=int.parse(account['quota_bytes'].toString());
      used=int.parse(account['used_bytes'].toString());
    }
    if (mounted) setState(()=>rows=items);
  }

  Future<void> run(Future<void> Function() task) async {
    if (busy) return;
    setState(() {busy=true; message='';});
    try {
      await task();
    } catch (error) {
      message = error.toString().contains('Quota exceeded') ? 'Storage full. Check pending uploads or ask your admin for more space.'
        : error.toString().contains('(409)') ? 'Name already in use. Choose another name.'
        : error.toString().contains('(413)') ? 'File exceeds the storage limit.'
        : 'Could not finish. Refresh to check saved files, then try again.';
    } finally {
      if (mounted) setState(() {busy=false; progress=null;});
    }
  }

  void navigate(VoidCallback change) {
    change();
    search.clear();
    folder.clear();
    creating=false;
    rows=[];
    run(refresh);
  }

  Future<void> pick(bool gallery) async {
    final selected = <XFile>[];
    if (gallery) {
      selected.addAll(await ImagePicker().pickMultiImage(requestFullMetadata:false));
    } else {
      final result = await FilePicker.platform.pickFiles(allowMultiple:true);
      if (result==null) return;
      for (final file in result.files) {
        if (file.path==null) throw const FormatException();
        selected.add(XFile(file.path!,name:file.name));
      }
    }
    if (!mounted || selected.isEmpty) return;
    if (widget.locked() && !await widget.unlock()) return;
    for (var i=0; i<selected.length; i++) {
      if (!mounted || widget.locked()) return;
      final file = selected[i];
      setState(()=>message='${i+1} of ${selected.length}  ·  ${file.name}');
      final size = await file.length();
      if (!mounted || widget.locked()) return;
      await widget.api.upload(file.name,size,file.openRead,(fraction) {
        if (mounted) setState(()=>progress=(i+fraction)/selected.length);
      },parent:photos ? null : parent);
    }
    if (!mounted) return;
    search.clear();
    if (gallery && widget.demo) {
      photos=true;
      creating=false;
      rows=[];
    }
    message = '${selected.length} saved ${widget.demo ? "in this demo only" : "to Drive"}';
    await refresh();
  }

  Future<void> save(Map row) async {
    final size=int.parse(row['bytes'].toString());
    if (Platform.isAndroid && await disk.invokeMethod<bool>('start',row['name'])==true) {
      var received=0;
      try {
        await widget.api.streamFile(row['id'],(chunk) async {
          if (!mounted) throw const FormatException();
          await disk.invokeMethod<bool>('append',chunk);
          received+=chunk.length;
          if (mounted) setState(()=>progress=size==0 ? 0 : received/size);
        },expected:size);
        await disk.invokeMethod<bool>('finish');
        message='Saved to Downloads';
      } catch (_) {
        await disk.invokeMethod<bool>('abort');
        message='Download interrupted. Check your connection and free device storage.';
      }
      return;
    }
    if (size>33554432) {
      message='Use web Drive for files over 32 MiB on this device.';
      return;
    }
    final data=await widget.api.download(row['id']);
    if (!mounted || widget.locked()) return;
    final target=await FilePicker.platform.saveFile(fileName:row['name'],bytes:data);
    if (target!=null) message='Saved to device';
  }

  Map? viewing;
  Map? shared;

  void view(Map? row) => setState(() {
    viewing=row;
    shared=null;
    message='';
  });

  Widget viewer(Map row) {
    final link=shared==null ? null : '${widget.api.base.origin}/share#${shared!['token']}';
    return PopScope(
      canPop:false,
      onPopInvokedWithResult:(didPop,result){if (!didPop && !busy) view(null);},
      child:Scaffold(
        backgroundColor:Colors.black,
        appBar:AppBar(
          leading:IconButton(onPressed:busy ? null : ()=>view(null),tooltip:'Back',icon:const Icon(Icons.arrow_back)),
          title:Text(row['name'],overflow:TextOverflow.ellipsis),
          actions:[IconButton(onPressed:busy ? null : ()=>run(()=>save(row)),tooltip:'Save original',icon:const Icon(Icons.download_outlined))]),
        body:SafeArea(child:Column(children:[
          Expanded(child:InteractiveViewer(maxScale:5,child:Center(child:_Photo(
            key:ValueKey(row['id']),api:widget.api,row:row,large:true)))),
          if (busy) const LinearProgressIndicator(),
          if (message.isNotEmpty) Text(message,style:const TextStyle(color:Colors.white)),
          if (!widget.demo) Padding(padding:const EdgeInsets.all(12),child:Column(children:[
            const Text('Anyone with the link can download the original, including metadata, for 24 hours.',
              textAlign:TextAlign.center,style:TextStyle(color:Colors.white70)),
            if (link==null) FilledButton.icon(icon:const Icon(Icons.link),label:const Text('Create link'),
              onPressed:busy ? null : ()=>run(() async {shared=await widget.api.sharePhoto(row['id']);}))
            else Wrap(spacing:10,children:[
              FilledButton(onPressed:busy ? null : ()=>run(() async {
                await Clipboard.setData(ClipboardData(text:link));
                message='Copied link';
              }),child:const Text('Copy link')),
              FilledButton(onPressed:busy ? null : ()=>run(() async {
                await widget.api.revokePhoto(shared!['id']);
                shared=null;
                message='Link revoked';
              }),child:const Text('Revoke'))
            ])
          ]))
        ]))));
  }

  Widget tile(Map row) {
    final directory=row['kind']=='folder';
    final name=row['name'] as String;
    final ext=name.split('.').last.toLowerCase();
    final icon=directory ? Icons.folder_rounded : switch(ext) {
      'mp4'||'mkv'||'mov'=>Icons.movie_outlined,
      'png'||'jpg'||'jpeg'||'webp'=>Icons.image_outlined,
      'pdf'=>Icons.picture_as_pdf_outlined,
      'mp3'||'wav'=>Icons.audiotrack,
      'zip'||'rar'=>Icons.folder_zip_outlined,
      _=>Icons.insert_drive_file_outlined
    };
    final size=int.tryParse(row['bytes'].toString())??0;
    final picture=!directory && ['jpg','jpeg','webp','gif','png'].contains(ext) && size<=33554432;
    return ListTile(
      leading:picture ? SizedBox.square(dimension:52,child:_Photo(key:ValueKey(row['id']),api:widget.api,row:row)) : CircleAvatar(child:Icon(icon)),
      title:Text(name,maxLines:1,overflow:TextOverflow.ellipsis),
      subtitle:directory ? null : Text(size<1024 ? '$size B' : size<1048576 ?
        '${(size/1024).toStringAsFixed(1)} KiB' : '${(size/1048576).toStringAsFixed(1)} MiB'),
      trailing:picture ? IconButton(tooltip:'Save original',onPressed:busy ? null : ()=>run(()=>save(row)),icon:const Icon(Icons.download_outlined)) : Icon(directory ? Icons.chevron_right : Icons.download_outlined,
        semanticLabel:directory ? 'Open folder' : 'Save to device'),
      onTap:busy ? null : () {
        if (directory) {navigate(()=>path.add(row));} else if (picture) {view(row);} else {run(()=>save(row));}
      });
  }

  @override
  Widget build(BuildContext context) {
    if (widget.locked()) {
      return Scaffold(body:Center(child:Column(mainAxisSize:MainAxisSize.min,children:[
        const Icon(Icons.lock_outline,size:48),
        if (busy) const LinearProgressIndicator() else ...[
          FilledButton(onPressed:()=>run(() async {if (await widget.unlock()) await refresh();}),
            child:const Text('Unlock with biometrics')),
          TextButton(onPressed:widget.exit,child:const Text('Sign out')),
        ]
      ])));
    }
    if (viewing!=null) return viewer(viewing!);
    final items=rows.where((r)=>r['name'].toString().toLowerCase().contains(search.text.toLowerCase())).toList();
    final width=MediaQuery.sizeOf(context).width;
    final rail=width>=650 && MediaQuery.sizeOf(context).height>=480;
    final nested=!photos && path.isNotEmpty;
    return Scaffold(
      appBar:AppBar(
        leading:nested ? IconButton(onPressed:busy ? null : ()=>navigate(()=>path.removeLast()),
          icon:const Icon(Icons.arrow_back),tooltip:'Parent folder') :
          Padding(padding:const EdgeInsets.all(10),child:Image.asset('assets/brand.png')),
        title:Text(photos ? 'Photos' : nested ? path.last['name'] : 'My Drive',overflow:TextOverflow.ellipsis),
        actions:[
          if (!photos) IconButton(onPressed:busy ? null : ()=>setState(()=>creating=!creating),
            icon:const Icon(Icons.create_new_folder_outlined),tooltip:'New folder'),
          IconButton(onPressed:busy ? null : ()=>run(refresh),icon:const Icon(Icons.refresh),tooltip:'Refresh'),
          IconButton(onPressed:busy ? null : widget.exit,icon:const Icon(Icons.logout),tooltip:widget.demo ? 'Exit demo' : 'Sign out'),
        ]),
      body:SafeArea(child:Row(children:[
        if (rail) NavigationRail(extended:width>=1050,labelType:width>=1050 ? NavigationRailLabelType.none : NavigationRailLabelType.all,
          selectedIndex:photos ? 1 : 0,
          onDestinationSelected:busy ? null : (i)=>navigate(()=>photos=i==1),
          destinations:const [
            NavigationRailDestination(icon:Icon(Icons.folder_outlined),label:Text('Files')),
            NavigationRailDestination(icon:Icon(Icons.photo_library_outlined),label:Text('Photos')),
          ]),
        Expanded(child:LayoutBuilder(builder:(context,bounds)=>Column(children:[
        ConstrainedBox(constraints:BoxConstraints(maxHeight:bounds.maxHeight*0.78),
          child:SingleChildScrollView(child:Padding(padding:const EdgeInsets.symmetric(horizontal:16,vertical:6),child:Column(children:[
          Text(widget.demo ? 'Local demo · 12 MiB per file · 36 MiB total · Clears on exit' :
            'Personal server · ${widget.api.base.origin}',maxLines:2,overflow:TextOverflow.ellipsis,style:Theme.of(context).textTheme.labelMedium),
          if (quota!=null) ...[
            Text('${space(used)} of ${space(quota!)} used',style:Theme.of(context).textTheme.labelMedium),
            LinearProgressIndicator(value:quota==0 ? 1 : (used/quota!).clamp(0.0,1.0)),
          ],
          const SizedBox(height:10),
          TextField(controller:search,onChanged:(_)=>setState((){}),
            decoration:InputDecoration(filled:true,border:const OutlineInputBorder(
              borderRadius:BorderRadius.all(Radius.circular(28)),borderSide:BorderSide.none),
              prefixIcon:const Icon(Icons.search),hintText:photos ? 'Search photos' : 'Search this folder',
              suffixIcon:search.text.isEmpty ? null : IconButton(icon:const Icon(Icons.clear),
                onPressed:()=>setState(search.clear)))),
          if (creating) TextField(controller:folder,autofocus:true,enabled:!busy,
            decoration:InputDecoration(labelText:'Folder name',suffixIcon:IconButton(
              tooltip:'Create folder',icon:const Icon(Icons.check),onPressed:()=>run(() async {
                final name=folder.text.trim();
                if (name.isEmpty) {message='Enter a name';return;}
                await widget.api.folder(name,parent);
                if (!mounted) return;
                folder.clear();
                search.clear();
                creating=false;
                await refresh();
              })))),
          Text(widget.demo ? 'Temporary storage only' : photos || path.isEmpty ? 'Uploads go to Drive root' :
            'Uploads go to ${path.last["name"]}',maxLines:1,overflow:TextOverflow.ellipsis,
            style:Theme.of(context).textTheme.labelMedium),
          Wrap(spacing:10,alignment:WrapAlignment.center,children:[
            if (!photos) FilledButton.icon(onPressed:busy ? null : ()=>run(()=>pick(false)),
              icon:const Icon(Icons.upload_file),label:const Text('Upload files')),
            OutlinedButton(onPressed:busy ? null : ()=>run(()=>pick(true)),
              child:Text(widget.demo ? 'Preview a photo' : 'Add photos')),
          ]),
          if (busy) LinearProgressIndicator(value:progress),
          if (message.isNotEmpty) Text(message,maxLines:2,overflow:TextOverflow.ellipsis),
        ])))),
        Expanded(child:items.isEmpty ? Center(child:Text(busy ? '' : search.text.isNotEmpty ?
          'No matches' : photos ? 'Add a photo to start your gallery' : 'Upload files or create a folder')) :
          photos ? GridView.builder(padding:const EdgeInsets.all(8),
            gridDelegate:SliverGridDelegateWithMaxCrossAxisExtent(maxCrossAxisExtent:width>=1280 ? 340 : width>=650 ? 240 : 190,
              mainAxisSpacing:4,crossAxisSpacing:4),itemCount:items.length,itemBuilder:(_,i){
                final row=items[i];
                return InkWell(onTap:busy ? null : ()=>view(row),
                  child:_Photo(key:ValueKey(row['id']),api:widget.api,row:row));
              }) :
          ListView.builder(itemCount:items.length,itemBuilder:(_,i)=>tile(items[i]))),
      ]))),
      ])),
      bottomNavigationBar:rail ? null : NavigationBar(selectedIndex:photos ? 1 : 0,
        onDestinationSelected:busy ? null : (i)=>navigate(()=>photos=i==1),
        destinations:const [
          NavigationDestination(icon:Icon(Icons.folder_outlined),selectedIcon:Icon(Icons.folder),label:'Files'),
          NavigationDestination(icon:Icon(Icons.photo_library_outlined),selectedIcon:Icon(Icons.photo_library),label:'Photos'),
        ]));
  }
}

class _Photo extends StatefulWidget {
  final BackupApi api;
  final Map row;
  final bool large;
  const _Photo({super.key,this.large=false,required this.api,required this.row});
  @override
  State<_Photo> createState()=>_PhotoState();
}

class _PhotoState extends State<_Photo> {
  late final data=widget.api.download(widget.row['id'],preview:true);
  @override
  Widget build(BuildContext context)=>ClipRRect(borderRadius:BorderRadius.circular(12),
    child:FutureBuilder<Uint8List>(future:data,builder:(_,snapshot){
      if (snapshot.hasError) return const Icon(Icons.broken_image_outlined,color:Colors.grey,semanticLabel:"Preview unavailable");
      if (!snapshot.hasData) return const Center(child:CircularProgressIndicator());
      return Image.memory(snapshot.data!,fit:widget.large ? BoxFit.contain : BoxFit.cover,cacheWidth:widget.large ? 1440 : 360,
        semanticLabel:widget.row['name'],errorBuilder:(_,error,stack)=>const Icon(Icons.broken_image_outlined));
    }));
}
