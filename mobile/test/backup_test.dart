import 'dart:convert';
import 'dart:typed_data';
import 'package:bharatbox/backup.dart';
import 'package:bharatbox/main.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

void main() {
  testWidgets('adding a folder keeps the authenticated watch and its existing policy', (tester) async {
    final messenger=TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
    final calls=<String>[];
    final session='bharatbox_session=${'a' * 43}';
    final api=BackupApi('https://box.test',MockClient((req) async =>
      http.Response('{}',200,headers:{'set-cookie':'$session; HttpOnly'})));
    messenger.setMockMethodCallHandler(BackupApi.folderChannel,(call) async {
      calls.add(call.method);
      final args=call.arguments as Map;
      expect(args['origin'],'https://box.test');
      expect(args['cookie'],session);
      if(call.method=='canAppend')return true;
      expect(args['mode'],'add');
      expect(args.containsKey('wifiOnly'),isFalse);
      expect(args.containsKey('chargingOnly'),isFalse);
      expect(args.containsKey('bandwidthMiB'),isFalse);
      return 'add';
    });
    addTearDown(()=>messenger.setMockMethodCallHandler(BackupApi.folderChannel,null));
    expect(await api.canAppendFolder(),isFalse);
    await expectLater(api.scheduleFolder('add'),throwsFormatException);
    expect(calls,isEmpty);
    await api.login('a@box.test','example','');
    expect(await api.canAppendFolder(),isTrue);
    expect(await api.scheduleFolder('add'),'add');
    await api.logout();
    expect(await api.canAppendFolder(),isFalse);
    expect(calls,['canAppend','choose']);
  });

  test('battery help selects the device family and has a fallback', () {
    expect(batteryTip(' Samsung '),contains('sleeping apps'));
    expect(batteryTip('XIAOMI'),contains('autostart'));
    expect(batteryTip('oppo'),contains('Auto launch'));
    expect(batteryTip('vivo'),contains('Autostart'));
    expect(batteryTip('other'),contains('App info'));
  });

  test('requires a TLS origin without user info or paths', () {
    for (final url in ['http://box.test', 'https://me@box.test', 'https://box.test/api', 'https://box.test?redirect=x']) {
      expect(() => serverUri(url), throwsFormatException);
    }
    expect(serverUri('https://box.test:9443/').origin, 'https://box.test:9443');
  });

  test('sends session and origin on each part and completes only after final bytes', () async {
    final session = 'bharatbox_session=${'a' * 43}';
    final calls = <String>[];
    final api = BackupApi('https://box.test', MockClient((req) async {
      expect(req.headers['Origin'], 'https://box.test');
      expect(req.followRedirects, false);
      final path = req.url.path;
      calls.add('${req.method} $path');
      if (path.endsWith('login')) {
        expect(jsonDecode(req.body)['code'], '123456');
        return http.Response('{}', 200, headers: {'set-cookie': '$session; HttpOnly'});
      }
      expect(req.headers['Cookie'], session);
      if (path.endsWith('uploads')) {
        expect(jsonDecode(req.body), {'name':'abc.jpg','bytes':3});
        return http.Response('{"id":"file","partBytes":2}', 201);
      }
      if (req.method == 'PUT') {
        expect(req.bodyBytes, path.endsWith('1') ? [255, 3] : [4]);
      }
      return http.Response('', 204);
    }));
    await api.login('a@box.test', 'example', '123456');
    final progress = <double>[];
    await api.upload('abc.jpg', 3, (start, end) =>
        Stream.value(Uint8List.fromList([255, 3, 4].sublist(start, end))), progress.add);
    await api.logout();
    expect(progress, [2/3, 1.0]);
    expect(calls, [
      'POST /api/auth/login', 'POST /api/drive/uploads', 'PUT /api/drive/uploads/file/parts/1',
      'PUT /api/drive/uploads/file/parts/2', 'POST /api/drive/uploads/file/complete',
      'DELETE /api/auth/session',
    ]);
  });

  testWidgets('backup actions stay hidden before authentication', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: BackupScreen()));
    expect(find.text('Verify and sign in'), findsOneWidget);
    expect(find.text('Select and back up photos'), findsNothing);
  });
}
