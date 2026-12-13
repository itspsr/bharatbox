import 'dart:convert';
import 'dart:math';
import 'dart:typed_data';
import 'package:crypto/crypto.dart';
import 'package:http/http.dart' as http;

// In-process transport for the demo only. No sockets or remote accounts.
class DemoClient extends http.BaseClient {
  static const origin = 'https://demo.invalid';
  static const email = 'demo@bharatbox.test';
  static const limit = 12 * 1024 * 1024;
  final _rng = Random.secure();
  late final _key = List.generate(20, (_) => _rng.nextInt(256));
  late final password = base64Url.encode(List.generate(9, (_) => _rng.nextInt(256)));
  String? _session;
  int _used = -1;
  bool _closed = false;
  int _size = 0;
  int _part = 1;
  final _data = BytesBuilder();
  Uint8List? photo;

  int get step => DateTime.now().millisecondsSinceEpoch ~/ 30000;
  String codeFor(int counter) {
    final bytes = ByteData(8)..setUint64(0, counter);
    final digest = Hmac(sha1, _key).convert(bytes.buffer.asUint8List()).bytes;
    final value = ByteData.sublistView(Uint8List.fromList(digest)).getUint32(digest.last & 15);
    return ((value & 0x7fffffff) % 1000000).toString().padLeft(6, '0');
  }

  @override
  void close() {
    _closed = true;
    _session = null;
    photo = null;
    _data.clear();
    super.close();
  }

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    http.StreamedResponse reply(int status, [Map<String, Object> data = const {}, String? cookie]) =>
        http.StreamedResponse(Stream.value(utf8.encode(jsonEncode(data))), status,
          headers: {if (cookie != null) 'set-cookie': cookie});
    if (_closed || request.url.origin != origin) return reply(403);
    final bytes = await request.finalize().toBytes();
    final route = '${request.method} ${request.url.path}';
    if (route == 'POST /api/auth/login') {
      final input = jsonDecode(utf8.decode(bytes)) as Map;
      final counter = step;
      if (input['email'] != email || input['password'] != password ||
          input['code'] != codeFor(counter) || counter <= _used) return reply(401);
      _used = counter;
      final token = base64Url.encode(List.generate(32, (_) => _rng.nextInt(256))).replaceAll('=', '');
      _session = 'bharatbox_session=$token';
      return reply(200, {'email': email}, '$_session; HttpOnly; Secure');
    }
    if (_session == null || request.headers['Cookie'] != _session) return reply(401);
    if (route == 'DELETE /api/auth/session') {
      close();
      return reply(200);
    }
    if (route == 'POST /api/drive/uploads') {
      final size = jsonDecode(utf8.decode(bytes))['bytes'] as int;
      if (size <= 0 || size > limit) return reply(413);
      _data.clear();
      _size = size;
      _part = 1;
      return reply(201, {'id': 'preview', 'partBytes': 524288});
    }
    if (_size > 0 && route == 'PUT /api/drive/uploads/preview/parts/$_part') {
      if (_data.length + bytes.length > _size) return reply(413);
      _data.add(bytes);
      _part++;
      return reply(200);
    }
    if (route == 'POST /api/drive/uploads/preview/complete' && _size > 0 && _data.length == _size) {
      photo = _data.takeBytes();
      _size = 0;
      return reply(200);
    }
    return reply(400);
  }
}
