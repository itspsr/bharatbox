import 'dart:io';
import 'package:bharatbox/pocket.dart';

// Exercise the real session URL and JavaScript without a phone or external network.
Future<void> main() async {
  for (final manage in [false, true]) {
    final root = await Directory.systemTemp.createTemp('pocket-browser-');
    final box = PocketInbox(Directory('${root.path}/inbox'), (_) {});
    try {
      await box.start(InternetAddress.loopbackIPv4, web: !manage, manage: manage);
      box.updateVitals({'Battery': '77%', 'App receive': '12.3 KiB/s'});
      final result = await Process.run('google-chrome', [
        '--headless', '--no-sandbox', '--disable-gpu', '--disable-background-networking',
        '--user-data-dir=${root.path}/profile', '--window-size=390,844',
        '--virtual-time-budget=4500', '--dump-dom', box.dashboard!,
      ]).timeout(const Duration(seconds: 40));
      final dom = (result.stdout as String).split('<script>').first;
      if (result.exitCode != 0 || !dom.contains('77%') ||
          !dom.contains('12.3 KiB/s') || dom.contains('Session closed or offline') ||
          !dom.contains(manage ? '0 files' : 'Waiting for sender')) {
        throw StateError('Pocket browser smoke failed (file access: $manage)');
      }
      stdout.writeln('Pocket browser passed (file access: $manage)');
    } finally {
      await box.stop();
      await root.delete(recursive: true);
    }
  }
}
