import 'dart:io';
import 'package:bharatbox/media_session.dart';
import 'package:bharatbox/pocket.dart';
import 'package:flutter_test/flutter_test.dart';

void main(){
  test('Personal cloud catches new media once per session and stops on request',() async {
    final root=await Directory.systemTemp.createTemp('personal-cloud');
    final source=await Directory('${root.path}/camera').create();
    final inbox=Directory('${root.path}/drive');
    final mirror=await Directory('${root.path}/mirror').create();
    final box=PocketInbox(inbox,(_){});
    Future<File> sample(String name,int value) async {
      final file=File('${source.path}/$name');
      await file.create(recursive:true);
      await file.writeAsBytes([value]);
      await file.setLastModified(DateTime.now().subtract(const Duration(minutes:1)));
      return file;
    }
    try{
      final pair=await box.start(InternetAddress.loopbackIPv4,batch:true,second:mirror);
      var active=true;
      final session=MediaSession(source,pair,DateTime.now().add(const Duration(minutes:1)),()=>active);
      await sample('trip/घर.JPG',1);
      await sample('.hidden/photo.jpg',7);
      await sample('notes.txt',8);
      await session.scan();
      expect(session.sent,1);
      await session.scan();
      expect(session.sent,1);
      await sample('video.mp4',2);
      await session.scan();
      expect(session.sent,2);
      active=false;
      await sample('after.png',3);
      await session.scan();
      final expired=MediaSession(source,pair,DateTime.now().subtract(const Duration(minutes:1)),()=>true);
      await expired.scan();
      for(final dir in [inbox,mirror]){
        expect(dir.listSync().cast<File>().map((f)=>f.readAsBytesSync().single),unorderedEquals([1,2]));
      }
    }finally{await box.stop();await root.delete(recursive:true);}
  });
}