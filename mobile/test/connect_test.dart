import "package:bharatbox/brand.dart";
import 'package:bharatbox/connect.dart';
import 'package:bharatbox/main.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  test('server QR accepts only canonical BharatBox HTTPS origins', () {
    expect(scannedOrigin('bharatbox:v1:https://home.example:8443'), 'https://home.example:8443');
    for (final bad in ['http://home.example', 'https://x@y.test', 'https://x.test/a', 'https://test?key=1', 'https://test#x']) {
      expect(() => scannedOrigin('bharatbox:v1:$bad'), throwsFormatException);
    }
    expect(() => scannedOrigin('https://example.org'), throwsFormatException);
  });
  testWidgets('reduced motion shows setup help and opens the local demo',(tester) async {
    await tester.pumpWidget(const MaterialApp(home:MediaQuery(
      data:MediaQueryData(disableAnimations:true),child:BackupScreen())));
    expect(find.byType(BrandScene),findsOneWidget);
    await tester.ensureVisible(find.text('Where do I get a server?'));
    await tester.tap(find.text('Where do I get a server?'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Open demo'));
    await tester.pumpAndSettle();
    expect(find.text('On-device demo'),findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('launch lasts two seconds then offers pairing', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: LaunchScreen()));
    await tester.pump(const Duration(milliseconds: 1999));
    expect(find.text('Your cloud. Your server.'), findsOneWidget);
    await tester.pump(const Duration(milliseconds: 1));
    expect(find.text('Scan server QR'), findsOneWidget);
  });
}
