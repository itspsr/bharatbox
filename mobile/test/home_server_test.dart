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

  test('Dashboard password, viewer read-only, API token and MCP',() async {
    final dir=await Directory.systemTemp.createTemp();
    final box=PocketInbox(dir,(_){});
    final client=HttpClient();
    try{
      await box.start(InternetAddress.loopbackIPv4,manage:true,password:'ownerpass',viewer:'viewpass'); // pragma: allowlist secret
      final base=box.dashboard!;
      var res=await (await client.getUrl(Uri.parse(base))).close();
      expect(res.statusCode,401); await res.drain();
      final viewerReq=await client.getUrl(Uri.parse(base));
      viewerReq.headers.set('authorization','Basic ${base64Encode(utf8.encode('viewer:viewpass' /* pragma: allowlist secret */))}');
      res=await viewerReq.close();
      expect(res.statusCode,200); await res.drain();
      final upload=await client.postUrl(Uri.parse('$base/upload'));
      upload.headers.set('authorization','Basic ${base64Encode(utf8.encode('viewer:viewpass' /* pragma: allowlist secret */))}');
      upload.headers.set('x-pocket-name','x.txt');
      upload.add(utf8.encode('hi'));
      res=await upload.close();
      expect(res.statusCode,403); await res.drain();
      final mcp=await client.postUrl(Uri.parse('$base/mcp'));
      mcp.headers.set('authorization','Bearer ${box.apiToken}');
      mcp.headers.contentType=ContentType.json;
      mcp.add(utf8.encode(jsonEncode({'jsonrpc':'2.0','id':1,'method':'tools/list'})));
      res=await mcp.close();
      expect(res.statusCode,200);
      expect(await utf8.decoder.bind(res).join(),contains('bharatbox_vitals'));
      expect(box.accessLog,isNotEmpty);
    }finally{
      client.close(force:true);
      await box.stop();
      await dir.delete(recursive:true);
    }
  });

  test('Multi-file site hosting serves assets and blocks traversal',() async {
    final dir=await Directory.systemTemp.createTemp();
    final box=PocketInbox(dir,(_){});
    final client=HttpClient();
    try{
      await box.start(InternetAddress.loopbackIPv4,siteFiles:{
        'index.html':Uint8List.fromList(utf8.encode('<h1>Site</h1>')),
        'style.css':Uint8List.fromList(utf8.encode('body{}')),
      });
      final base=box.dashboard!;
      var res=await (await client.getUrl(Uri.parse(base))).close();
      expect(await utf8.decoder.bind(res).join(),contains('Site'));
      res=await (await client.getUrl(Uri.parse('${base}style.css'))).close();
      expect(res.headers.contentType?.mimeType,'text/css');
      await res.drain();
      res=await (await client.getUrl(Uri.parse('${base}../secret'))).close();
      expect(res.statusCode,404); await res.drain();
    }finally{
      client.close(force:true);
      await box.stop();
      await dir.delete(recursive:true);
    }
  });
}
