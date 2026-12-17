import 'dart:io';
import 'media_session.dart';
import 'pocket.dart';

String chooseStorage(List<String> paths,String current,bool manual){
  if(paths.isEmpty)throw StateError('No storage detected');
  if(manual||(current.isNotEmpty&&current!=paths.first))return current;
  if(paths.length==2)return paths.last;
  if(paths.length>2)return '';
  return paths.first;
}

Future<void> checkStorage(Directory folder,int free) async {
  if(free<64*1024*1024)throw StateError('Free up at least 64 MiB and try again.');
  if(!await folder.exists())throw StateError('Reconnect the selected drive.');
  final probe=await folder.createTemp('.check-');
  try{
    final file=File('${probe.path}/test');
    await file.writeAsBytes([42],flush:true);
    if((await file.readAsBytes()).single!=42)throw StateError('Drive failed the write check.');
  }finally{await probe.delete(recursive:true);}
}

extension SelectedFolder on MediaSession {
  Future<void> backupSelected(List<Map> rows,Future<File> Function(String) stage) async {
    for(final row in rows){
      if(!running)return;
      final id=row['id'] as String;
      final size=row['size'] as int;
      final stamp="$size:${row['modified']}";
      if(known[id]==stamp)continue;
      if(size<1||size>pocketLimit){
        skipped++;
      }else{
        final file=await stage(id);
        try{
          if(!running)return;
          if(await file.length()!=size)throw StateError('Media changed during backup');
          await sendPocketFile(receiver,row['name'] as String,file,progress:progress);
          sent++;
        }finally{if(await file.exists())await file.delete();}
      }
      known[id]=stamp;
    }
  }
}
