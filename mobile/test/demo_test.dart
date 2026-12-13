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
    await api.logout();
    expect(client.photo, isNull);
  });
  testWidgets('practice login opens the local photo preview', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: DemoScreen()));
    await tester.tap(find.text('Use current code'));
    await tester.ensureVisible(find.text('Verify demo sign-in'));
    await tester.tap(find.text('Verify demo sign-in'));
    await tester.pumpAndSettle();
    expect(find.text('Preview a photo'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });
}
