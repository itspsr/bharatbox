import 'dart:io';
import 'dart:convert';
import 'dart:typed_data';
import 'package:bharatbox/pocket.dart';
import 'package:crypto/crypto.dart' as hashes;
import 'package:flutter_test/flutter_test.dart';

void main(){
  test('Phone vitals handle warmup, resets and missing sensors', () {
    final sampler = PocketVitals();
    expect(sampler.sample({'elapsed':1000,'rx':0,'cpu':100})['App receive'], '—');
    final values = sampler.sample({'elapsed':5000,'rx':8192,'cpu':1100,
      'availableRam':1073741824,'path':'private'}, freeBytes:2147483648);
    expect(values['App receive'], '2.0 KiB/s');
    expect(values['App CPU (1 core)'], '25.0%');
    expect(values['RAM available'], '1.00 GiB');
    expect(values['Drive free'], '2.00 GiB');
    expect(values['Battery temp'], '—');
    expect(values.containsKey('path'), isFalse);
    expect(sampler.sample({'elapsed':9000,'rx':1})['App receive'], '—');
  });

  test('Vitals require the active Storage Hub link', () async {
    final dir = await Directory.systemTemp.createTemp();
    final box = PocketInbox(dir, (_) {});
    final client = HttpClient();
    try {
      await box.start(InternetAddress.loopbackIPv4, manage:true);
      box.updateVitals({'Battery':'77%'});
      final url = Uri.parse('${box.dashboard!}/vitals');
      final bad = await (await client.getUrl(url.replace(path:'/vitals'))).close();
      expect(bad.statusCode, 404);
      await bad.drain();
      final good = await (await client.getUrl(url)).close();
      expect(good.headers.value('cache-control'), 'no-store');
      expect(jsonDecode(await utf8.decoder.bind(good).join()), {'Battery':'77%'});
    } finally {
      client.close(force:true);
      await box.stop();
      await dir.delete(recursive:true);
    }
  });
  test('Long QR sessions require opt-in and do not extend browser access',() async {
    expect(pocketLimit,4294967295);
    expect(pocketBrowserLimit,512*1024*1024);
    expect(pocketWindow(extended:false,browser:false).inMinutes,30);
    expect(pocketWindow(extended:true,browser:true).inMinutes,30);
    final extended=pocketWindow(extended:true,browser:false);
    expect(extended.inMinutes,120);
    final dir=await Directory.systemTemp.createTemp('qr-session');
    final box=PocketInbox(dir,(_){});
    try{
      await expectLater(box.start(InternetAddress.loopbackIPv4,duration:extended,manage:true),throwsArgumentError);
      await expectLater(box.start(InternetAddress.loopbackIPv4,duration:extended,web:true),throwsArgumentError);
      await box.start(InternetAddress.loopbackIPv4,duration:extended);
      expect(box.running,isTrue);
    }finally{await box.stop();await dir.delete(recursive:true);}
  });

  test('Interrupted QR writes retain complete chunks across overnight reconnect',() async {
    final root=await Directory.systemTemp.createTemp('qr-recovery');
    final dest=await Directory('${root.path}/inbox').create();
    final box=PocketInbox(dest,(_){});
    try{
      final bytes=Uint8List(pocketChunk+41)..last=17;
      final digest=hashes.sha256.convert(bytes).toString();
      final source=await File('${root.path}/sample').writeAsBytes(bytes);
      final partial=await File('${dest.path}/.$digest.part').writeAsBytes([...bytes.take(pocketChunk),9,8]);
      await partial.setLastModified(DateTime.now().subtract(const Duration(hours:12)));
      await cleanPocketTemps(dest);
      expect(await partial.exists(),isTrue);
      final pair=await box.start(InternetAddress.loopbackIPv4);
      int? first;
      await sendPocketFile(pair,'test.mp4',source,progress:(offset,size){first??=offset;});
      expect(first,pocketChunk);
      expect((dest.listSync().single as File).readAsBytesSync(),bytes);
      await partial.create();
      await partial.setLastModified(DateTime.now().subtract(const Duration(days:8)));
      await cleanPocketTemps(dest);
      expect(await partial.exists(),isFalse);
    }finally{await box.stop();await root.delete(recursive:true);}
  });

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
      box.updateVitals({'Battery':'66%'});
      final response=await (await client.getUrl(Uri.parse(box.dashboard!))).close();
      expect(response.statusCode,200);
      expect(await response.transform(utf8.decoder).join(),allOf(contains('Waiting for sender'),contains('66%')));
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

  test('QR retry reuses a verified copy after restart, refuses corruption',() async {
    final root=await Directory.systemTemp.createTemp('retry');
    final dest=Directory('${root.path}/inbox');
    final mirror=await Directory('${root.path}/mirror').create();
    final source=await File('${root.path}/source').writeAsBytes([1,2,3,4]);
    var box=PocketInbox(dest,(_){});
    try{
      var pair=await box.start(InternetAddress.loopbackIPv4,second:mirror);
      await sendPocketFile(pair,'same.jpg',source);
      await box.stop();
      // Reconstruct the receiver, as if its process restarted after the ACK was lost.
      box=PocketInbox(dest,(_){});
      pair=await box.start(InternetAddress.loopbackIPv4,second:mirror);
      int? firstOffset;
      await sendPocketFile(pair,'same.jpg',source,progress:(offset,size){firstOffset??=offset;});
      await box.stop();
      expect(firstOffset,4);
      final saved=dest.listSync().single as File;
      expect(pocketName(saved),'same.jpg');
      expect(saved.readAsBytesSync(),[1,2,3,4]);
      expect(mirror.listSync().length,1);
      // Same expected destination but wrong bytes: the retry must not overwrite or ACK it.
      await saved.writeAsBytes([4,3,2,1]);
      pair=await box.start(InternetAddress.loopbackIPv4);
      await expectLater(sendPocketFile(pair,'same.jpg',source),throwsA(anything));
      expect(saved.readAsBytesSync(),[4,3,2,1]);
      expect(dest.listSync().length,1);
    }finally{await box.stop();await root.delete(recursive:true);}
  });

  test('Receiver refuses writes when selected drive space is insufficient',() async {
    final root=await Directory.systemTemp.createTemp('full-drive');
    final dest=Directory('${root.path}/inbox');
    final source=await File('${root.path}/source').writeAsBytes([1,2,3,4]);
    final box=PocketInbox(dest,(_){},space:()async=>100);
    try{
      final pair=await box.start(InternetAddress.loopbackIPv4);
      await expectLater(sendPocketFile(pair,'sample.jpg',source),throwsA(anything));
      expect(dest.listSync().whereType<File>().where((file)=>!file.uri.pathSegments.last.startsWith('.')),isEmpty);
    }finally{await box.stop();await root.delete(recursive:true);}
  });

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
