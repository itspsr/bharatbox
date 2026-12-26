import 'dart:io';
import 'package:crypto/crypto.dart' show sha256;
import 'package:flutter/services.dart' show MethodChannel;
import 'dart:convert';
import 'dart:math';
import 'dart:typed_data';
import 'package:http/http.dart' as http;

Uri serverUri(String address) {
  final uri = Uri.parse(address.trim());
  if (uri.scheme != 'https' || uri.host.isEmpty || uri.userInfo.isNotEmpty ||
      uri.hasQuery || uri.hasFragment || (uri.path.isNotEmpty && uri.path != '/')) {
    throw const FormatException('Enter your HTTPS server origin');
  }
  return uri.resolve('/api/');
}

class FactorRequired implements Exception {}

class BackupApi {
  static const folderChannel=MethodChannel('bharatbox/folder');
  Future<bool> canAppendFolder() async {
    if (_cookie == null) return false;
    return await folderChannel.invokeMethod<bool>('canAppend', {'origin':base.origin,'cookie':_cookie}) ?? false;
  }

  Future<String?> scheduleFolder(String mode, {bool wifiOnly=true, bool? chargingOnly, int? bandwidthMiB}) async {
    final limit=bandwidthMiB??(mode=='import'?0:4);
    if(!['watch','import','add'].contains(mode)||limit<0||limit>64)throw const FormatException('Invalid backup options');
    if (_cookie==null) throw const FormatException();
    if (mode == 'add') {
      return folderChannel.invokeMethod<String>('choose',{'mode':mode,'origin':base.origin,'cookie':_cookie});
    }
    final socket=await SecureSocket.connect(base.host,base.port,timeout:const Duration(seconds:15));
    try {
      final certificate=socket.peerCertificate;
      if(certificate==null) throw const FormatException('Server certificate unavailable');
      final fingerprint=sha256.convert(certificate.der).toString();
      return await folderChannel.invokeMethod<String>('choose',{'mode':mode,'origin':base.origin,'cookie':_cookie,'pin':fingerprint,
        'wifiOnly':wifiOnly,'chargingOnly':chargingOnly??(mode!='import'),'bandwidthMiB':limit});
    } finally {
      socket.destroy();
    }
  }
  final Uri base;
  final http.Client client;
  String? _cookie;

  BackupApi(String address, this.client) : base = serverUri(address);

  Future<Map> _send(String method, String path, [Object? body]) async {
    final req = http.Request(method, base.resolve(path))..followRedirects = false;
    req.headers['Origin'] = base.origin;
    if (_cookie != null) req.headers['Cookie'] = _cookie!;
    if (body is Uint8List) {
      req.headers['Content-Type'] = 'application/octet-stream';
      req.bodyBytes = body;
    } else if (body != null) {
      req.headers['Content-Type'] = 'application/json';
      req.bodyBytes = utf8.encode(jsonEncode(body));
    }
    final response = await client.send(req).timeout(const Duration(minutes: 3));
    final text = await response.stream.bytesToString().timeout(const Duration(seconds: 30));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      if (path=='auth/login' && response.statusCode==401 && text.startsWith('{') &&
          jsonDecode(text)['code']=='SECOND_FACTOR_REQUIRED') throw FactorRequired();
      if (response.statusCode==409 && text.contains('Storage quota exceeded')) {
        throw http.ClientException('Quota exceeded');
      }
      throw http.ClientException('Request failed (${response.statusCode})');
    }
    if (path == 'auth/login') {
      final match = RegExp(r'^bharatbox_session=[a-zA-Z0-9_-]{43};').firstMatch(
        response.headers['set-cookie'] ?? '',
      );
      if (match == null) throw http.ClientException('Missing session');
      _cookie = match[0]!.split(';').first;
    }
    final value = text.isEmpty ? {} : jsonDecode(text);
    return value is List ? {'items': value} : value as Map;
  }

  Future<List<Map>> list(String? parent, {bool photos = false}) async {
    final query = parent == null ? '' : '?parent=${Uri.encodeQueryComponent(parent)}';
    final result = await _send('GET', photos ? 'photos' : 'drive/items$query');
    return (result['items'] as List).cast<Map>();
  }

  Future<List<Map>> collections() async {
    final data=await _send('GET','collections');
    return (data['items'] as List).cast<Map>();
  }
  Future<void> mark(String id,String label,bool enabled) async {
    await _send('PUT','collections/${Uri.encodeComponent(id)}/$label',{'enabled':enabled});
  }
  Future<void> indexPhoto(String id) async {
    await _send('POST','photos/${Uri.encodeComponent(id)}/index');
  }

  Future<Map> sharePhoto(String id) => _send('POST','drive/items/${Uri.encodeComponent(id)}/shares',{
    'expiresAt':DateTime.now().toUtc().add(const Duration(days:1)).toIso8601String().substring(0,19)+'Z'
  });

  Future<void> revokePhoto(String id) async {
    await _send('DELETE','drive/shares/${Uri.encodeComponent(id)}');
  }

  Future<void> folder(String name, String? parent) async {
    await _send('POST','drive/folders', {'name':name, if(parent != null) 'parent':parent});
  }

  Future<void> checkServer() async {
    final health=await _send('GET','health').timeout(const Duration(seconds:10));
    if (health['ok']!=true || health['service']!='bharatbox' || health['origin']!=base.origin) {
      throw const FormatException('Check the server version and HTTPS origin');
    }
  }

  Future<Map> account() => _send('GET','account');

  Future<Uint8List> download(String id, {bool preview=false}) async {
    final output=BytesBuilder(copy:false);
    await streamFile(id,(bytes) async {
      if (output.length+bytes.length>33554432) throw const FormatException();
      output.add(bytes);
    },preview:preview);
    return output.takeBytes();
  }

  Future<void> streamFile(String id, Future<void> Function(Uint8List) write,
      {bool preview=false,int? expected}) async {
    if (!RegExp(r'^[a-zA-Z0-9_-]+$').hasMatch(id)) throw const FormatException();
    final path = preview ? 'photos/$id/image' : 'drive/files/$id';
    final req = http.Request('GET',base.resolve(path))..followRedirects = false;
    req.headers.addAll({'Cookie':_cookie!, 'Origin':base.origin});
    const timeout = Duration(seconds:45);
    final response = await client.send(req).timeout(timeout);
    final output=BytesBuilder(copy:false);
    var count=0;
    await for (final bytes in response.stream.timeout(timeout)) {
      count+=bytes.length;
      if (response.statusCode!=200 || (expected!=null && count>expected)) {
        throw http.ClientException('Download unavailable');
      }
      output.add(bytes);
      if (output.length>=524288) await write(output.takeBytes());
    }
    if (response.statusCode!=200 || (expected!=null && count!=expected)) {
      throw http.ClientException('Incomplete download');
    }
    if (output.isNotEmpty) await write(output.takeBytes());
  }

  Future<void> login(String email, String password, String code) async {
    await _send('POST', 'auth/login', {
      'email': email.trim(), 'password': password, if (code.isNotEmpty) 'code': code,
    });
  }

  Future<void> logout() async {
    try {
      await _send('DELETE', 'auth/session');
    } finally {
      _cookie = null;
      client.close();
    }
  }

  Future<void> upload(String name, int size,
      Stream<Uint8List> Function(int, int) read, void Function(double) progress, {String? parent}) async {
    if (size <= 0) throw const FormatException('Empty file');
    final created = await _send('POST', 'drive/uploads', {'name': name, 'bytes': size, if(parent != null) 'parent':parent});
    final part = created['partBytes'] as int;
    if (part <= 0 || part > 8 * 1024 * 1024) throw const FormatException('Invalid part size');
    final path = 'drive/uploads/${created["id"]}';
    Future<Uint8List> prepare(int start) async {
      final end = min(size, start + part);
      final chunk = BytesBuilder(copy: false);
      await for (final bytes in read(start, end)) {
        chunk.add(bytes);
      }
      if (chunk.length != end - start) throw const FormatException('File changed');
      return chunk.takeBytes();
    }

    // Read at most one part ahead while the current PUT is in flight.
    var current=await prepare(0);
    for (var start=0; start<size; start+=part) {
      final end=min(size,start+part);
      final results=await Future.wait<Object>([
        _send('PUT', '$path/parts/${start ~/ part + 1}',current),
        if (end<size) prepare(end),
      ]);
      if (end<size) current=results.last as Uint8List;
      progress(end / size);
    }
    await _send('POST', '$path/complete');
  }
}

String batteryTip(String brand) {
  switch (brand.toLowerCase().trim()) {
    case 'samsung':
      return 'Check Battery and Background usage limits. Look for BharatBox in sleeping apps.';
    case 'redmi':
    case 'poco':
    case 'xiaomi':
      return 'If available, check Background autostart and Battery saver for BharatBox.';
    case 'vivo':
      return 'If available, check Autostart and background power consumption for BharatBox.';
    case 'oppo':
    case 'realme':
      return 'If available, check Auto launch and Allow background activity for BharatBox.';
    default:
      return 'Open App info and check whether Android restricts background battery use.';
  }
}
