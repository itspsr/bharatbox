import 'package:video_player/video_player.dart';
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
  String order = "default";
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
      photos ? widget.api.collections() : widget.api.list(parent),
      if (!widget.demo) widget.api.account(),
    ]);
    final items=results.first as List<Map>;
    if (!widget.demo) {
      final account=results.last as Map;
      quota=int.parse(account['quota_bytes'].toString());
      used=int.parse(account['used_bytes'].toString());
    }
    if (mounted) setState((){
      rows=items;
      if(photos && viewing!=null) viewing=rows.where((r)=>r['id']==viewing!['id']).firstOrNull;
    });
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
    shelf="";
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
      shelf="";
      creating=false;
      rows=[];
    }
    message = '${selected.length} saved ${widget.demo ? "in this demo only" : "to Drive"}';
    await refresh();
  }

  Future<void> backups() async {
    final status=await BackupApi.folderChannel.invokeMethod<String>('status');
    final brand=await BackupApi.folderChannel.invokeMethod<String>('manufacturer');
    final canAdd=await widget.api.canAppendFolder();
    if (!mounted || widget.locked()) return;
    final choice=await showDialog<String>(context:context,builder:(ctx)=>AlertDialog(
      title:const Text('Media backup'),
      content:SingleChildScrollView(child:Column(mainAxisSize:MainAxisSize.min,children:[
        Text(status??'Off'),
        const Text('Start automatic backup, then add more folders here. Starting a new backup or import replaces all selected folders. Media goes to Drive, even while locked. The active session is encrypted on this phone until stopped, expired or signed out.'),
        ListTile(title:const Text('Backup delayed? Open app settings'),subtitle:Text(batteryTip(brand??'')),
          onTap:()=>Navigator.pop(ctx,'settings')),
        if(canAdd) ListTile(title:const Text('Add another folder'),subtitle:const Text('Keep all previous folders and use the same backup preferences.'),
          onTap:()=>Navigator.pop(ctx,'add')),
        ListTile(title:Text(canAdd?'Replace all backup folders':'Automatic folder backup'),subtitle:const Text('Choose Camera, Screenshots, WhatsApp or another local folder. Includes existing media and subfolders.'),
          onTap:()=>Navigator.pop(ctx,'watch')),
        ListTile(title:const Text('Import Google Takeout'),subtitle:const Text('Choose an extracted Google Photos folder. Includes subfolders. Skips JSON and album metadata.'),
          onTap:()=>Navigator.pop(ctx,'import')),
      ])),
      actions:[
        TextButton(onPressed:()=>Navigator.pop(ctx,'stop'),child:const Text('Stop backup')),
        TextButton(onPressed:()=>Navigator.pop(ctx),child:const Text('Close')),
      ]));
    if (!mounted || choice==null || widget.locked()) return;
    if (choice=='settings') {
      final opened=await BackupApi.folderChannel.invokeMethod<bool>('appSettings');
      if (opened!=true && mounted) setState(()=>message='Open Settings, Apps, BharatBox.');
      return;
    }
    if (choice=='add') {
      final mode=await widget.api.scheduleFolder('add');
      if(mode!=null) message='Folder included in the next automatic scan';
      return;
    }
    if (choice=='stop') {
      await BackupApi.folderChannel.invokeMethod<void>('stop');
      message='Backup stopped';
    } else {
      var wifiOnly=true, chargingOnly=choice!='import';
      var limit=choice=='import'?0:4;
      final approved=await showDialog<bool>(context:context,builder:(ctx)=>StatefulBuilder(
        builder:(ctx,update)=>AlertDialog(
          title:const Text('Backup preferences'),
          content:SingleChildScrollView(child:Column(mainAxisSize:MainAxisSize.min,children:[
            SwitchListTile(title:const Text('Unmetered Wi-Fi only'),value:wifiOnly,
              onChanged:(v)=>update(()=>wifiOnly=v),subtitle:const Text('Turn off to allow mobile data charges.')),
            SwitchListTile(title:const Text('Charging only'),value:chargingOnly,
              onChanged:(v)=>update(()=>chargingOnly=v)),
            const Text('Android still pauses jobs when battery is low.'),
            const SizedBox(height:12),
            const Text('Upload speed limit'),
            Wrap(spacing:8,children:[for(final speed in [1,4,8,0])
              ChoiceChip(label:Text(speed==0?'Unlimited':'$speed MiB/s'),selected:limit==speed,
                onSelected:(_)=>update(()=>limit=speed))]),
          ])),
          actions:[TextButton(onPressed:()=>Navigator.pop(ctx,false),child:const Text('Cancel')),
            FilledButton(onPressed:()=>Navigator.pop(ctx,true),child:const Text('Choose folder'))],
        )));
      if(!mounted||approved!=true||widget.locked())return;
      final mode=await widget.api.scheduleFolder(choice,wifiOnly:wifiOnly,chargingOnly:chargingOnly,bandwidthMiB:limit);
      if (mode!=null) message='Queued · check Media backup for progress';
    }
  }

  Map? playing;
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

  String shelf='';
  static const shelves=<String,String>{
    'recent':'Recently saved','favourites':'Favourites','selfies':'Selfies','videos':'Videos',
    'portraits':'Portraits','duplicates':'Duplicates','documents':'Documents'
  };
  static const marks=['favourites','selfies','portraits','documents'];
  bool marked(Map row,String key)=>(row['labels'] as List?)?.contains(key)??false;

  Widget collectionCards(Map<String,List<Map>> sets,double width){
    const icons=[Icons.schedule,Icons.favorite,Icons.camera_front,Icons.movie,Icons.portrait,Icons.copy,Icons.description];
    const colors=[0xff174b53,0xff883455,0xff5d4e91,0xff945229];
    return GridView.builder(padding:const EdgeInsets.all(12),
      gridDelegate:SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount:width>=1000?4:width>=690?3:2,
        mainAxisExtent:width>=690?170:125,mainAxisSpacing:10,crossAxisSpacing:10),
      itemCount:shelves.length,itemBuilder:(_,i){
        final key=shelves.keys.elementAt(i);
        final members=sets[key]!;
        final cover=members.where((r)=>r['media']=='photo').firstOrNull;
        return Material(color:Color(colors[i%4]),borderRadius:BorderRadius.circular(16),clipBehavior:Clip.antiAlias,
          child:Stack(fit:StackFit.expand,children:[
            if(cover!=null) _Photo(key:ValueKey(cover['id']),api:widget.api,row:cover),
            const DecoratedBox(decoration:BoxDecoration(gradient:LinearGradient(begin:Alignment.topCenter,end:Alignment.bottomCenter,
              colors:[Colors.black38,Colors.black12,Colors.black87]))),
            Padding(padding:const EdgeInsets.all(12),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
              Row(children:[Icon(icons[i],color:Colors.white),const Spacer(),Text('${members.length}',style:const TextStyle(color:Colors.white))]),
              const Spacer(),Text(shelves[key]!,maxLines:2,overflow:TextOverflow.ellipsis,
                style:const TextStyle(fontWeight:FontWeight.bold,color:Colors.white))
            ])),
            Material(color:Colors.transparent,child:InkWell(onTap:busy?null:()=>setState(()=>shelf=key)))
          ]));
      });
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
          if(photos) SingleChildScrollView(scrollDirection:Axis.horizontal,child:Row(children:[
            for(final key in marks) Padding(padding:const EdgeInsets.symmetric(horizontal:4),
              child:FilterChip(label:Text(shelves[key]!),selected:marked(row,key),
                onSelected:busy || (marked(row,key) && !(row['manual'] as List).contains(key)) ? null :
                  (enabled)=>run(() async {await widget.api.mark(row['id'],key,enabled);await refresh();})))
          ])),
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
    final clip=!directory && !widget.demo && Platform.isAndroid && ['mp4','webm','mov','m4v','3gp'].contains(ext) && size<=268435456;
    final picture=!directory && ['jpg','jpeg','webp','gif','png'].contains(ext) && size<=33554432;
    return ListTile(
      contentPadding:const EdgeInsets.symmetric(horizontal:16,vertical:4),
      shape:RoundedRectangleBorder(borderRadius:BorderRadius.circular(16)),
      tileColor:Theme.of(context).colorScheme.surface,
      leading:picture ? SizedBox.square(dimension:52,child:_Photo(key:ValueKey(row['id']),api:widget.api,row:row)) : CircleAvatar(backgroundColor:directory ? const Color(0xfffff1ce) : Theme.of(context).colorScheme.primaryContainer, foregroundColor:directory ? const Color(0xff986000) : null,child:Icon(clip?Icons.play_circle_outline:icon)),
      title:Text(name,maxLines:1,overflow:TextOverflow.ellipsis),
      subtitle:directory ? null : Text(size<1024 ? '$size B' : size<1048576 ?
        '${(size/1024).toStringAsFixed(1)} KiB' : '${(size/1048576).toStringAsFixed(1)} MiB'),
      trailing:(picture || clip) ? IconButton(tooltip:'Save original',onPressed:busy ? null : ()=>run(()=>save(row)),icon:const Icon(Icons.download_outlined)) : Icon(directory ? Icons.chevron_right : Icons.download_outlined,
        semanticLabel:directory ? 'Open folder' : 'Save to device'),
      onTap:busy ? null : () {
        if (directory) {navigate(()=>path.add(row));} else if (clip) {setState(()=>playing=row);} else if (picture) {view(row);} else {run(()=>save(row));}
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
    if (playing!=null) return _ClipPreview(widget.api,playing!,()=>setState(()=>playing=null));
    if (viewing!=null) return viewer(viewing!);
    final counts=<String,int>{};
    if(photos) for(final r in rows){
      final digest=r['digest'] as String?;
      if(digest!=null && r['media']=='photo') counts[digest]=(counts[digest]??0)+1;
    }
    final sets=<String,List<Map>>{for(final k in shelves.keys) k:[]};
    if(photos) for(final r in rows){
      if(r['media']=='photo'){
        sets['recent']!.add(r);
        if((counts[r['digest']]??0)>1) sets['duplicates']!.add(r);
        for(final k in marks){if(marked(r,k)) sets[k]!.add(r);}
      } else {sets[r['media']=='video'?'videos':'documents']!.add(r);}
    }
    final source=photos ? sets[shelf]??sets['recent']! : rows;
    final items=source.where((r)=>r['name'].toString().toLowerCase().contains(search.text.toLowerCase())).toList();
    if (!photos && order != 'default') {
      items.sort((a,b) {
        if (a['kind'] != b['kind']) return a['kind']=='folder' ? -1 : 1;
        if (order=='size' && a['kind']=='file') {
          return (int.tryParse(b['bytes'].toString())??0).compareTo(int.tryParse(a['bytes'].toString())??0);
        }
        final result=a['name'].toString().toLowerCase().compareTo(b['name'].toString().toLowerCase());
        return order=='reverse' ? -result : result;
      });
    }
    final width=MediaQuery.sizeOf(context).width;
    final rail=width>=650 && MediaQuery.sizeOf(context).height>=480;
    final nested=!photos && path.isNotEmpty;
    return Scaffold(
      appBar:AppBar(
        leading:nested ? IconButton(onPressed:busy ? null : ()=>navigate(()=>path.removeLast()),
          icon:const Icon(Icons.arrow_back),tooltip:'Parent folder') :
          Padding(padding:const EdgeInsets.all(10),child:Image.asset('assets/brand.png')),
        title:Text(photos ? (shelves[shelf]??(shelf=='collections'?'Collections':'Photos')) : nested ? path.last['name'] : 'My Drive',overflow:TextOverflow.ellipsis),
        actions:[
          if (!widget.demo && Platform.isAndroid) IconButton(onPressed:busy?null:()=>run(backups),icon:const Icon(Icons.backup_outlined),tooltip:'Media backup'),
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
              prefixIcon:photos ? const Icon(Icons.search) : PopupMenuButton<String>(
                tooltip:'Sort files',initialValue:order,icon:const Icon(Icons.sort_rounded),
                onSelected:(value)=>setState(()=>order=value),
                itemBuilder:(_)=>const [
                  PopupMenuItem(value:'default',child:Text('Default order')),
                  PopupMenuItem(value:'name',child:Text('Name A–Z')),
                  PopupMenuItem(value:'reverse',child:Text('Name Z–A')),
                  PopupMenuItem(value:'size',child:Text('Largest first')),
                ]),hintText:photos ? 'Search photos' : 'Search this folder',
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
        if(photos) SingleChildScrollView(scrollDirection:Axis.horizontal,child:Row(children:[
          for(final key in ['','collections']) Padding(padding:const EdgeInsets.symmetric(horizontal:5),child:ChoiceChip(
            label:Text(key.isEmpty?'Timeline':'Collections'),selected:shelf==key,
            onSelected:busy?null:(_)=>setState((){shelf=key;search.clear();}))),
          if(!widget.demo && shelf=='duplicates') TextButton(onPressed:busy?null:()=>run(() async {
            var failed=0;
            for(final row in sets['recent']!.where((r)=>r['digest']==null)){
              if(!mounted || widget.locked()) return;
              try{await widget.api.indexPhoto(row['id']);}catch(_){failed++;}
            }
            await refresh();
            message=failed==0?'Index updated':'$failed skipped';
          }),child:const Text('Index photos'))
        ])),
        Expanded(child:photos && shelf=='collections' && search.text.isEmpty ? collectionCards(sets,width) : items.isEmpty ? Center(child:Text(busy ? '' : search.text.isNotEmpty ?
          'No matches' : photos && shelf.isNotEmpty ? 'No items in this collection' : photos ? 'Add a photo to start your gallery' : 'Upload files or create a folder')) :
          photos && shelf!='videos' && shelf!='documents' ? GridView.builder(padding:const EdgeInsets.all(8),
            gridDelegate:SliverGridDelegateWithMaxCrossAxisExtent(maxCrossAxisExtent:width>=1280 ? 340 : width>=650 ? 240 : 190,
              mainAxisSpacing:4,crossAxisSpacing:4),itemCount:items.length,itemBuilder:(_,i){
                final row=items[i];
                return InkWell(onTap:busy ? null : ()=>view(row),
                  child:_Photo(key:ValueKey(row['id']),api:widget.api,row:row));
              }) :
          ListView.separated(padding:const EdgeInsets.all(12),separatorBuilder:(_,i)=>const SizedBox(height:6),itemCount:items.length,itemBuilder:(_,i)=>tile(items[i]))),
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

class _ClipPreview extends StatefulWidget {
  final BackupApi api;
  final Map row;
  final VoidCallback close;
  const _ClipPreview(this.api,this.row,this.close);
  @override
  State<_ClipPreview> createState()=>_ClipPreviewState();
}

class _ClipPreviewState extends State<_ClipPreview> {
  VideoPlayerController? player;
  Directory? cache;
  bool error=false;

  @override
  void initState(){
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final size=int.parse(widget.row['bytes'].toString());
      if(size>268435456) throw const FormatException();
      final dir=await Directory.systemTemp.createTemp('bb-preview-');
      if(!mounted){await dir.delete();return;}
      cache=dir;
      final file=File('${dir.path}/preview');
      final output=await file.open(mode:FileMode.write);
      try {
        await widget.api.streamFile(widget.row['id'],(data) async {
          if(!mounted) throw const FormatException();
          await output.writeFrom(data);
        },expected:size);
      } finally {await output.close();}
      if(!mounted)return;
      final controller=VideoPlayerController.file(file);
      player=controller;
      await controller.initialize();
      if(mounted)setState((){});
    } catch(_){if(mounted)setState(()=>error=true);}
  }

  @override
  void dispose(){
    player?.dispose();
    cache?.delete(recursive:true).catchError((_)=>Directory.systemTemp);
    super.dispose();
  }

  @override
  Widget build(BuildContext context){
    final c=player;
    return Scaffold(appBar:AppBar(leading:BackButton(onPressed:widget.close),title:Text(widget.row['name'],overflow:TextOverflow.ellipsis)),
      body:Center(child:error ? const Text('Preview unavailable. Save the original to play it.') :
        c==null || !c.value.isInitialized ? const Text('Loading video into temporary storage…') :
        Column(children:[
          Expanded(child:Center(child:AspectRatio(aspectRatio:c.value.aspectRatio,child:VideoPlayer(c)))),
          VideoProgressIndicator(c,allowScrubbing:true),
          SafeArea(child:ValueListenableBuilder<VideoPlayerValue>(valueListenable:c,builder:(_,value,child)=>
            IconButton(icon:Icon(value.isPlaying?Icons.pause:Icons.play_arrow),onPressed:value.isPlaying?c.pause:c.play))),
        ])));
  }
}
