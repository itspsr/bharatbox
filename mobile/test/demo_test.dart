import 'dart:typed_data';
import 'package:bharatbox/backup.dart';
import 'package:bharatbox/demo_client.dart';
import 'package:bharatbox/demo.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

void main() {
  test('demo rejects missing code and replay, preserves chunks and clears on exit', () async {
    final client = DemoClient();
    final api = BackupApi(DemoClient.origin, client);
    Future<void> login(String code) => api.login(DemoClient.email, client.password, code);
    await expectLater(login(''), throwsA(isA<http.ClientException>()));
    final otp = client.codeFor(client.step);
    await login(otp);
    await expectLater(login(otp), throwsA(isA<http.ClientException>()));
    final data = Uint8List(524290)..last = 9;
    await api.upload('preview.jpg', data.length, (a,b) => Stream.value(data.sublist(a,b)), (_) {});
    expect(client.photo, orderedEquals(data));
    final item=(await api.collections()).single;
    expect(item['digest'],isNotNull);
    await api.mark(item['id'],'favourites',true);
    expect((await api.collections()).single['labels'],contains('favourites'));
    await api.mark(item['id'],'favourites',false);
    expect((await api.collections()).single['labels'],isEmpty);
    await api.logout();
    expect(client.photo, isNull);
  });
  test('demo folders, file downloads and global gallery', () async {
    final client = DemoClient();
    final api = BackupApi(DemoClient.origin,client);
    await api.login(DemoClient.email,client.password,client.codeFor(client.step));
    await api.folder('Travel',null);
    final id = (await api.list(null)).single['id'];
    for (final name in ['ticket.pdf','clip.mp4','lake.jpg']) {
      await api.upload(name,2,(a,b)=>Stream.value(Uint8List.fromList([1,2])),(_){},parent:id);
    }
    expect(await api.list(null),hasLength(1));
    final files = await api.list(id);
    expect(files,hasLength(3));
    expect(await api.download(files.first['id']),orderedEquals([1,2]));
    expect((await api.list(null,photos:true)).single['name'],'lake.jpg');
    await api.logout();
    expect(client.files,isEmpty);
  });
  testWidgets('practice login opens the local photo preview', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: DemoScreen()));
    await tester.tap(find.text('Use current code'));
    await tester.ensureVisible(find.text('Verify demo sign-in'));
    await tester.tap(find.text('Verify demo sign-in'));
    await tester.pumpAndSettle();
    expect(find.text('Preview a photo'), findsOneWidget);
    expect(find.text('Temporary storage only'),findsOneWidget);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.text('Exit demo?'),findsOneWidget);
    await tester.tap(find.text('Stay'));
    await tester.pumpAndSettle();
    expect(find.text('Temporary storage only'),findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });
}
