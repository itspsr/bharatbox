import 'dart:io';
import 'pocket.dart';

/// One approved folder and receiver per session. Nothing persists after stop.
class MediaSession {
  final Directory folder;
  final PocketPair receiver;
  final DateTime expires;
  final bool Function() active;
  final void Function(int,int)? progress;
  final _known=<String,String>{};
  int sent=0,skipped=0;

  MediaSession(this.folder,this.receiver,this.expires,this.active,{this.progress});

  bool get running=>active()&&DateTime.now().isBefore(expires);
  String get summary=>'Saved $sent · skipped $skipped';

  Future<void> scan() async {
    if(!running)return;
    await for(final entry in folder.list(recursive:true,followLinks:false)){
      if(!running)return;
      if(entry is! File)continue;
      final path=entry.path.substring(folder.path.length);
      if(path.split(Platform.pathSeparator).any((part)=>part.startsWith('.')))continue;
      if(!RegExp(r'\.(jpe?g|png|webp|mp4|mov|heic)$',caseSensitive:false).hasMatch(path))continue;
      final stat=await entry.stat();
      if(stat.type!=FileSystemEntityType.file ||
         DateTime.now().difference(stat.modified).inSeconds<5)continue;
      final stamp='${stat.size}:${stat.modified.microsecondsSinceEpoch}';
      if(_known[path]==stamp)continue;
      if(stat.size<1||stat.size>pocketLimit){
        skipped++;
      }else{
        if(!running)return;
        await sendPocketFile(receiver,entry.uri.pathSegments.last,entry,progress:progress);
        sent++;
      }
      _known[path]=stamp;
    }
  }
}
