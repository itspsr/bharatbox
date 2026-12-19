import 'drop.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'backup.dart';

String scannedOrigin(String value) {
  const prefix = 'bharatbox:v1:';
  if (!value.startsWith(prefix)) throw const FormatException();
  final address = value.substring(prefix.length);
  final origin = serverUri(address).origin;
  if (address != origin || !RegExp(r'^https://[a-z0-9.-]+(:[0-9]+)?$').hasMatch(origin)) {
    throw const FormatException();
  }
  return origin;
}

class ScanServer extends StatefulWidget {
  const ScanServer({super.key});
  @override
  State<ScanServer> createState() => _ScanServerState();
}

class _ScanServerState extends State<ScanServer> {
  bool done = false;
  String hint = 'Open Security settings on your computer and scan the BharatBox code.';
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Scan server QR')),
    body: SafeArea(child: Column(children: [
      Expanded(child: MobileScanner(onDetect: (capture) {
        if (!mounted || done || !ModalRoute.of(context)!.isCurrent) return;
        for (final barcode in capture.barcodes) {
          try {
            if (barcode.rawValue?.startsWith('bbdrop:v1:')==true) {
              DropTarget.parse(barcode.rawValue!);
              done=true;
              Navigator.pop(context,barcode.rawValue);
              return;
            }
            final origin = scannedOrigin(barcode.rawValue ?? '');
            done = true;
            Navigator.pop(context, origin);
            return;
          } on FormatException {
            setState(() => hint = 'Use the QR in BharatBox Security settings or go back to enter the address manually.');
          }
        }
      })),
      Padding(padding: const EdgeInsets.all(24), child: Text(hint)),
    ])),
  );
}
