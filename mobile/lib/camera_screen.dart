import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';
import 'dart:typed_data';

import 'package:camera/camera.dart';
import 'package:flutter/services.dart' show MethodChannel;
import 'package:material_ui/material_ui.dart';

/// Opt-in camera live view. Nothing runs until this screen is opened and
/// the LAN switch is turned on; closing the screen stops everything.
class CameraScreen extends StatefulWidget {
  const CameraScreen({super.key});
  @override
  State<CameraScreen> createState() => _CameraScreenState();
}

class _CameraScreenState extends State<CameraScreen> {
  static const _device = MethodChannel('bharatbox/pocket');
  CameraController? _controller;
  String _message = 'Starting camera…';
  HttpServer? _server;
  Timer? _snapshots;
  Uint8List? _frame;
  String? _link;

  @override
  void initState() {
    super.initState();
    _start();
  }

  Future<void> _start() async {
    try {
      final cameras = await availableCameras();
      if (cameras.isEmpty) throw StateError('No camera found');
      final controller = CameraController(cameras.first, ResolutionPreset.medium,
          enableAudio: false);
      await controller.initialize();
      if (!mounted) {
        await controller.dispose();
        return;
      }
      setState(() {
        _controller = controller;
        _message = 'Camera is on. LAN view is off.';
      });
    } catch (_) {
      if (mounted) {
        setState(() => _message =
            'Camera unavailable. Allow camera permission in Android settings, then reopen.');
      }
    }
  }

  Future<void> _toggleLan(bool on) async {
    if (!on) {
      await _stopLan();
      if (mounted) setState(() => _message = 'Camera is on. LAN view is off.');
      return;
    }
    try {
      final ip = await _device.invokeMethod<String>('wifi');
      if (ip == null) throw StateError('No Wi-Fi');
      final server = await HttpServer.bind(InternetAddress(ip), 0);
      _server = server;
      final token = base64Url.encode(
          List<int>.generate(18, (_) => Random.secure().nextInt(256)));
      _link = 'http://$ip:${server.port}/$token';
      server.listen((request) async {
        final out = request.response;
        try {
          out.headers.set('Cache-Control', 'no-store');
          if (request.uri.path == '/$token/frame.jpg' && _frame != null) {
            out.headers.contentType = ContentType('image', 'jpeg');
            out.contentLength = _frame!.length;
            out.add(_frame!);
          } else if (request.uri.path == '/$token') {
            out.headers.contentType = ContentType.html;
            out.write('<!doctype html><meta charset="utf-8">'
                '<meta name="viewport" content="width=device-width,initial-scale=1">'
                '<title>BharatBox Camera</title>'
                '<body style="background:#000;margin:0">'
                '<img id="v" style="width:100vw;height:100vh;object-fit:contain">'
                '<script>const i=document.getElementById("v");'
                'setInterval(()=>i.src=location.pathname+"/frame.jpg?t="+Date.now(),2000);'
                'i.src=location.pathname+"/frame.jpg"</script>');
          } else {
            out.statusCode = 404;
          }
        } finally {
          try {
            await out.close();
          } on IOException {
            out.done.ignore();
          }
        }
      });
      _snapshots = Timer.periodic(const Duration(seconds: 2), (_) async {
        final controller = _controller;
        if (controller == null || !controller.value.isInitialized) return;
        try {
          final shot = await controller.takePicture();
          _frame = await File(shot.path).readAsBytes();
        } catch (_) {}
      });
      if (mounted) {
        setState(() => _message = 'LAN view on. Anyone with the link can watch.');
      }
    } catch (_) {
      await _stopLan();
      if (mounted) {
        setState(() => _message = 'Could not start LAN view. Check Wi-Fi.');
      }
    }
  }

  Future<void> _stopLan() async {
    _snapshots?.cancel();
    _snapshots = null;
    await _server?.close(force: true);
    _server = null;
    _link = null;
    _frame = null;
  }

  @override
  void dispose() {
    _stopLan();
    _controller?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final controller = _controller;
    return Scaffold(
      appBar: AppBar(title: const Text('Camera live view')),
      body: ListView(padding: const EdgeInsets.all(18), children: [
        if (controller != null && controller.value.isInitialized)
          AspectRatio(
              aspectRatio: controller.value.aspectRatio,
              child: CameraPreview(controller))
        else
          const SizedBox(
              height: 220, child: Center(child: Icon(Icons.videocam_off_outlined, size: 56))),
        const SizedBox(height: 14),
        Text(_message),
        SwitchListTile(
          title: const Text('Watch on home Wi-Fi'),
          subtitle: const Text(
              'Private link, unencrypted HTTP, about 1 frame every 2 seconds. Microphone stays off.'),
          value: _server != null,
          onChanged: controller == null ? null : _toggleLan,
        ),
        if (_link != null) SelectableText(_link!),
      ]),
    );
  }
}
