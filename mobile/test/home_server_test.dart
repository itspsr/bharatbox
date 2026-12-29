import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';
import 'package:bharatbox/home_api.dart';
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

  test('Local companion contract, allowlist, scoped errors and redirect refusal',() async {
    final server=await HttpServer.bind(InternetAddress.loopbackIPv4,0);
    final api=HomeApi('hdt_test_only',port:server.port);
    final calls=<String>[];
    var code=200;
    server.listen((request) async {
      calls.add('${request.method} ${request.uri.path}');
      expect(request.headers.value('authorization'),'Bearer hdt_test_only');
      expect(request.headers.value('x-homedroid-request'),'1');
      await request.drain();
      final r=request.response;
      r.statusCode=code;
      if(code==302) r.headers.set('Location','/other');
      r.write(jsonEncode({'core':[{'id':'ssh','installed':true,'enabled':true,'port':8022},{'id':'tunnel'}],
        'apps':[{'id':'immich'},{'id':'jellyfin','installed':true},{'id':'unknown'}]}));
      await r.close();
    });
    try {
      final list=await api.list();
      expect(list.length,4);
      expect(list.first.port,8022);
      for(final i in [0,2,3]) { await api.change(list[i]); }
      await expectLater(api.change(list[1]),throwsStateError);
      expect(calls,['GET /api/modules','POST /api/modules/ssh/disable',
        'POST /api/modules/immich/install','POST /api/modules/jellyfin/enable']);
      for(final status in [403,302]) { code=status; await expectLater(api.list(),throwsStateError); }
      expect(calls.length,6);
    } finally {
      api.close();
      await server.close(force:true);
    }
  });
}
