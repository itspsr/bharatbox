import 'dart:convert';
import 'dart:io';
import 'package:bharatbox/pocket.dart';
import 'package:flutter_test/flutter_test.dart';

void main(){
  test('Browser upload aborts before publishing when power or storage becomes unsafe',() async {
    final root=await Directory.systemTemp.createTemp('pocket-browser-fault');
    var checks=0;
    final box=PocketInbox(root,(_){},ready:()async=>++checks==1);
    final client=HttpClient();
    try{
      await box.start(InternetAddress.loopbackIPv4,manage:true);
      final request=await client.postUrl(Uri.parse('${box.dashboard!}/upload'));
      request.headers.set('X-Pocket-Name','battery.jpg');
      request.contentLength=3;
      request.add([1,2,3]);
      final response=await request.close();
      await response.drain<void>();
      expect(response.statusCode,503);
      expect(root.listSync(recursive:true).whereType<File>(),isEmpty);
    }finally{
      client.close(force:true);
      await box.stop();
      await root.delete(recursive:true);
    }
  });

  test('Browser transfers, range preview and second copy',() async {
    final temp=await Directory.systemTemp.createTemp('hub');
    final box=PocketInbox(Directory('${temp.path}/phone'),(_){});
    final second=await Directory('${temp.path}/usb').create();
    final client=HttpClient();
    try{
      await box.start(InternetAddress.loopbackIPv4,manage:true,second:second);
      final base=box.dashboard!;
      Future<int> upload(String name) async {
        final r=await client.postUrl(Uri.parse('$base/upload'));
        r.headers.set('X-Pocket-Name',Uri.encodeComponent(name));
        r.contentLength=4;
        r.add([1,2,3,4]);
        final response=await r.close();
        await response.drain<void>();
        return response.statusCode;
      }
      expect(await upload('Trip/घर.jpg'),201);
      expect(await upload('Trip/घर.jpg'),409);
      expect(await upload('Trip/video.mp4'),201);
      expect(await upload('../outside'),400);
      expect(second.listSync().length,2);
      final list=await (await client.getUrl(Uri.parse('$base/list'))).close();
      final entries=jsonDecode(await list.transform(utf8.decoder).join())['files'] as List;
      expect(entries.length,2);
      final item=await client.getUrl(Uri.parse("$base/item/${entries.first['id']}?view=1"));
      item.headers.set('Range','bytes=1-2');
      final result=await item.close();
      expect(result.statusCode,206);
      expect(await result.expand((b)=>b).toList(),[2,3]);
      await second.delete(recursive:true);
      expect(await upload('last.jpg'),202);
      expect(File('${box.directory.path}/Shared/last.jpg').readAsBytesSync(),[1,2,3,4]);
    }finally{
      client.close(force:true);
      await box.stop();
      await temp.delete(recursive:true);
    }
  });
}