import 'dart:convert';
import 'package:bharatbox/backup.dart';
import 'package:bharatbox/main.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

void main() {
  for (final mfa in [false,true]) {
    testWidgets('server before credentials, conditional factor $mfa',(tester) async {
      final paths=<String>[];
      http.Client client()=>MockClient((req) async {
        final path=req.url.path;
        paths.add(path);
        if (path=='/api/health') {
          expect(req.followRedirects,false);
          expect(req.body,isEmpty);
          return http.Response('{"ok":true,"service":"bharatbox","origin":"https://box.test"}',200);
        }
        if (path=='/api/auth/login') {
          final body=jsonDecode(req.body);
          if (mfa && body['code']==null) {
            return http.Response('{"code":"SECOND_FACTOR_REQUIRED"}',401);
          }
          expect(body['code'],mfa ? '123456' : isNull);
          return http.Response('{}',200,headers:{'set-cookie':"bharatbox_session=${'a'*43}; HttpOnly"});
        }
        if (path=='/api/account') return http.Response('{"used_bytes":"10","quota_bytes":"1073741824"}',200);
        return http.Response('[]',200);
      });
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pumpWidget(MaterialApp(home:BackupScreen(clientFactory:client,authenticate:() async=>true)));
      Future<void> submit(String input,String label) async {
        await tester.enterText(find.byType(TextField),input);
        await tester.tap(find.widgetWithText(FilledButton,label));
        await tester.pumpAndSettle();
      }
      expect(find.text('Try demo'),findsOneWidget);
      await submit('https://other.test','Next');
      expect(find.text('Email'),findsNothing);
      await submit('box.test','Next');
      expect(find.text('Try demo'),findsNothing);
      expect(find.text('Scan server QR'),findsNothing);
      expect(find.text('Email'),findsOneWidget);
      await submit('user@box.test','Next');
      expect(paths,['/api/health','/api/health']);
      await submit('test input','Verify and sign in');
      if (mfa) {
        expect(find.text('My Drive'),findsNothing);
        tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
        tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
        tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
        await tester.pump(const Duration(seconds:5));
        tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
        tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
        tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
        await tester.pump();
        expect(find.text('Two-step verification'),findsOneWidget);
        await tester.pump(const Duration(seconds:86));
        await tester.pumpAndSettle();
        expect(find.text('Welcome back'),findsOneWidget);
        await submit('test input','Verify and sign in');
        expect(find.text('Two-step verification'),findsOneWidget);
        await submit('123456','Verify code');
      }
      expect(paths,contains("/api/account"));
      expect(find.text('My Drive'),findsOneWidget);
      expect(find.textContaining('1.00 GiB'),findsOneWidget);
    });
  }

  test('stream checks expected length before completing',() async {
    final api=BackupApi('https://box.test',MockClient((req) async {
      if (req.url.path.endsWith('login')) {
        return http.Response('{}',200,headers:{'set-cookie':"bharatbox_session=${'a'*43}; HttpOnly"});
      }
      return http.Response('abc',200);
    }));
    await api.login('user@box.test','input','');
    await expectLater(api.streamFile('file',(bytes) async {},expected:4),throwsA(isA<http.ClientException>()));
    final bytes=<int>[];
    await api.streamFile('file',(chunk) async {bytes.addAll(chunk);},expected:3);
    expect(bytes,utf8.encode('abc'));
  });
}
