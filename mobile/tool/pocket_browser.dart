import 'dart:async';
import 'dart:io';
import 'dart:typed_data';
import 'package:bharatbox/pocket.dart';

// Exercise the real session URL and JavaScript without a phone or external network.
Future<void> main() async {
  for (final mode in ['monitor','hub','website']) {
    final manage = mode == 'hub';
    final host = mode == 'website';
    final root = await Directory.systemTemp.createTemp('pocket-browser-');
    final box = PocketInbox(Directory('${root.path}/inbox'), (_) {});
    Timer? samples;
    try {
      await box.start(InternetAddress.loopbackIPv4, web: !manage && !host, manage: manage,
          site:host ? Uint8List.fromList('<h1>Pocket site</h1>'.codeUnits) : null);
      // Real samples expire after 15 seconds. Keep sampling during Chrome startup.
      if (!host) {
        void sample() => box.updateVitals({'Battery': '77%', 'App receive': '12.3 KiB/s'});
        sample();
        samples = Timer.periodic(const Duration(seconds: 2), (_) => sample());
      }
      final result = await Process.run('google-chrome', [
        '--headless', '--no-sandbox', '--disable-gpu', '--disable-background-networking',
        '--user-data-dir=${root.path}/profile', '--window-size=390,844',
        '--virtual-time-budget=4500', '--dump-dom', box.dashboard!,
      ]).timeout(const Duration(seconds: 40));
      final dom = (result.stdout as String).split('<script>').first;
      if (host) {
        if (result.exitCode != 0 || !dom.contains('Pocket site')) throw StateError('Website failed');
        stdout.writeln('Website passed');
      } else if (result.exitCode != 0 || !dom.contains('77%') ||
          !dom.contains('12.3 KiB/s') || dom.contains('Session closed or offline') ||
          !dom.contains(manage ? '0 files' : 'Waiting for sender')) {
        final missing = ['77%', '12.3 KiB/s', manage ? '0 files' : 'Waiting for sender']
            .where((value) => !dom.contains(value)).join(', ');
        final offline = dom.contains('Session closed or offline');
        throw StateError('Pocket $mode failed (exit ${result.exitCode}, missing [$missing], offline $offline)');
      }
      stdout.writeln('Pocket browser passed (file access: $manage)');
    } finally {
      samples?.cancel();
      await box.stop();
      await root.delete(recursive: true);
    }
  }
}
