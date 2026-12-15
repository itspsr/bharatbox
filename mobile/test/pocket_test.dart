import 'dart:io';
import 'dart:convert';
import 'dart:typed_data';
import 'package:bharatbox/pocket.dart';
import 'package:flutter_test/flutter_test.dart';

void main(){
  test('Resume a large transfer across sessions with a read-only dashboard',() async {
    final dir=await Directory.systemTemp.createTemp('resume');
    final dest=Directory('${dir.path}/inbox');
    late PocketInbox box;
    var interrupt=true;
    box=PocketInbox(dest,(_){},progress:(offset,size){
      if(interrupt && offset==pocketChunk){interrupt=false;box.stop();}
    });
    final client=HttpClient();
    try{
      final source=File('${dir.path}/source');
      final bytes=Uint8List(9*1024*1024+71);
      for(var i=0;i<bytes.length;i+=997){bytes[i]=i%251;}
      await source.writeAsBytes(bytes);
      final first=await box.start(InternetAddress.loopbackIPv4,web:true);
      final response=await (await client.getUrl(Uri.parse(box.dashboard!))).close();
      expect(response.statusCode,200);
      expect(await response.transform(utf8.decoder).join(),contains('Waiting for sender'));
      await expectLater(sendPocketFile(first,'sample.mp4',source),throwsA(anything));
      expect((dest.listSync().single as File).lengthSync(),pocketChunk);
      final next=await box.start(InternetAddress.loopbackIPv4);
      int? resumed;
      await sendPocketFile(next,'sample.mp4',source,progress:(offset,size){resumed??=offset;});
      expect(resumed,pocketChunk);
      final output=dest.listSync().single as File;
      expect(output.path,endsWith('sample.mp4'));
      expect(await output.readAsBytes(),bytes);
    }finally{
      client.close(force:true);
      await box.stop();
      await dir.delete(recursive:true);
    }
  },timeout:const Timeout(Duration(minutes:3)));

  test('Clean up only stale interrupted transfers',() async {
    final dir=await Directory.systemTemp.createTemp('pocket-clean');
    try{
      final old=await File('${dir.path}/.abcd1234ABCD.part').create();
      await old.setLastModified(DateTime.now().subtract(const Duration(hours:2)));
      final active=await File('${dir.path}/.abcd1234EFGH.part').create();
      final original=await File('${dir.path}/holiday.jpg').create();
      await cleanPocketTemps(dir);
      expect(old.existsSync(),false);
      expect(active.existsSync(),true);
      expect(original.existsSync(),true);
    }finally{await dir.delete(recursive:true);}
  });
  test('Pairing is limited to private IPv4 addresses',(){
    final key=List<int>.filled(32,1);
    final code=PocketPair('192.168.1.5',34567,key).code;
    expect(PocketPair.parse(code).key,key);
    expect(()=>PocketPair.parse(code.replaceFirst('192.168.1.5','8.8.8.8')),throwsFormatException);
    expect(()=>PocketPair.parse('not a pairing code'),throwsFormatException);
  });
  test('Two local peers store and acknowledge the original bytes once',() async {
    final dir=await Directory.systemTemp.createTemp('pocket-test');
    final box=PocketInbox(dir,(_){});
    try{
      final pair=await box.start(InternetAddress.loopbackIPv4);
      final bytes=Uint8List.fromList(List.generate(131072,(i)=>i%256));
      final source=await File('${dir.path}/sample').writeAsBytes(bytes);
      await sendPocketFile(pair,'फोटो.jpg',source);
      await source.delete();
      final file=dir.listSync().single as File;
      expect(file.path,endsWith('_फोटो.jpg'));
      expect(await file.readAsBytes(),bytes);
      await box.stop();
      expect(box.running,false);
    }finally{await box.stop();await dir.delete(recursive:true);}
  });
  test('A stopped or expired receiver does not accept new files',() async {
    final dir=await Directory.systemTemp.createTemp('expiry');
    final box=PocketInbox(dir,(_){});
    try{
      await box.start(InternetAddress.loopbackIPv4,duration:const Duration(milliseconds:20));
      await Future<void>.delayed(const Duration(milliseconds:100));
      expect(box.running,false);
      expect(dir.listSync(),isEmpty);
    }finally{await box.stop();await dir.delete(recursive:true);}
  });
}
