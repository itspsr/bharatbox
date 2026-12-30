import 'package:bharatbox/server_console.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  testWidgets('Server Console has Overview, Services and Settings tabs',
      (tester) async {
    await tester.pumpWidget(const MaterialApp(home: ServerConsole()));
    // The console opens immediately with defaults; settings/log restore
    // (real file IO and platform channels, which do not complete under
    // the test's fake async clock) runs in the background and must not
    // gate the Overview tab behind a loading spinner.
    await tester.pump();

    expect(find.text('Server Console'), findsOneWidget);
    expect(find.text('Overview'), findsWidgets);
    expect(find.text('Check this phone'), findsOneWidget);

    await tester.tap(find.text('Services').last);
    await tester.pump();
    expect(find.text('Personal Cloud receiver'), findsOneWidget);

    await tester.enterText(find.byType(TextField), 'inbox');
    await tester.pump();
    expect(find.text('Pocket inbox'), findsOneWidget);
    expect(find.text('Personal Cloud receiver'), findsNothing);

    await tester.tap(find.text('Settings').last);
    await tester.pump();
    expect(find.text('Appearance'), findsOneWidget);
    expect(find.text('Console theme'), findsOneWidget);
    expect(find.text('OLED black'), findsOneWidget);

    await tester.pumpWidget(const SizedBox());
  });
}
