import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';
import 'package:bharatbox/pocket.dart';
import 'package:flutter_test/flutter_test.dart';

void main(){
  test('Website is isolated, read-only, size limited and short-lived',() async {
    final dir=await Directory.systemTemp.createTemp();
    final box=PocketInbox(dir,(_){});
    final client=HttpClient();
    try {
      final site=Uint8List.fromList(utf8.encode('<h1>Welcome</h1>'));
      await expectLater(box.start(InternetAddress.loopbackIPv4,site:site,web:true),throwsArgumentError);
      await expectLater(box.start(InternetAddress.loopbackIPv4,site:site,duration:const Duration(hours:1)),throwsArgumentError);
      await expectLater(box.start(InternetAddress.loopbackIPv4,site:Uint8List(4194305)),throwsArgumentError);
      await box.start(InternetAddress.loopbackIPv4,site:site);
      final url=Uri.parse(box.dashboard!);
      final res=await (await client.getUrl(url)).close();
      expect(res.headers.value('content-security-policy'),contains('sandbox'));
      expect(await utf8.decoder.bind(res).join(),'<h1>Welcome</h1>');
      final missing=await (await client.getUrl(url.resolve('list'))).close();
      expect(missing.statusCode,404);
      await missing.drain();
      final post=await (await client.postUrl(url)).close();
      expect(post.statusCode,405);
      await post.drain();
      await box.stop();
      expect(box.dashboard,isNull);
    } finally {
      client.close(force:true);
      await box.stop();
      await dir.delete(recursive:true);
    }
  });


}
