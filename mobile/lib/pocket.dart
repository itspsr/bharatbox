import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';
import 'dart:typed_data';
import 'package:crypto/crypto.dart' as hashes;
import 'package:cryptography/cryptography.dart';

const pocketLimit = 8 * 1024 * 1024;
final _cipher = AesGcm.with256bits();
final _random = Random.secure();
List<int> _bytes(int count) => List.generate(count, (_) => _random.nextInt(256));

bool localAddress(String host) {
  final ip = InternetAddress.tryParse(host);
  if (ip == null || ip.type != InternetAddressType.IPv4 || ip.address != host) return false;
  final a = ip.rawAddress;
  return a[0] == 10 || (a[0] == 192 && a[1] == 168) ||
      (a[0] == 172 && a[1] >= 16 && a[1] <= 31);
}

class PocketPair {
  final String host;
  final int port;
  final List<int> key;
  PocketPair(this.host, this.port, this.key);
  String get code => 'bb-pocket:1:$host:$port:${base64Url.encode(key)}';
  static PocketPair parse(String code) {
    final parts = code.split(':');
    if (parts.length != 5 || parts[0] != 'bb-pocket' || parts[1] != '1' ||
        !localAddress(parts[2]) || parts[4].length != 44) throw const FormatException();
    final port = int.parse(parts[3]);
    final key = base64Url.decode(parts[4]);
    if (port < 1024 || port > 65535 || key.length != 32) throw const FormatException();
    return PocketPair(parts[2], port, key);
  }
}

String _safeName(String name) {
  if (name.isEmpty || name.startsWith('.') || name.trim() != name ||
      utf8.encode(name).length > 180 ||
      RegExp(r'[\\/:*?"<>|\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]').hasMatch(name)) {
    throw const FormatException('Choose a shorter, simple file name');
  }
  return name;
}

Future<Uint8List> _read(Socket socket, int cap) async {
  final buffer = BytesBuilder(copy:false);
  int? expected;
  await for (final block in socket.timeout(const Duration(seconds:15))) {
    if (buffer.length + block.length > cap + 4) throw const FormatException();
    buffer.add(block);
    if (expected == null && buffer.length >= 4) {
      expected = ByteData.sublistView(buffer.toBytes()).getUint32(0);
      if (expected < 28 || expected > cap) throw const FormatException();
    }
    if (expected != null && buffer.length >= expected + 4) {
      if (buffer.length != expected + 4) throw const FormatException();
      return Uint8List.sublistView(buffer.takeBytes(),4);
    }
  }
  throw const FormatException('Interrupted');
}

Future<void> _write(Socket socket, List<int> data) async {
  socket.add((ByteData(4)..setUint32(0,data.length)).buffer.asUint8List());
  socket.add(data);
  await socket.flush().timeout(const Duration(seconds:30));
}

Future<List<int>> _encrypt(PocketPair pair, List<int> data, int purpose) async {
  final box = await _cipher.encrypt(data,secretKey:SecretKey(pair.key),
      nonce:_bytes(12),aad:[1,purpose]);
  return box.concatenation();
}

Future<List<int>> _decrypt(PocketPair pair, List<int> data, int purpose) =>
    _cipher.decrypt(SecretBox.fromConcatenation(data,nonceLength:12,macLength:16),
      secretKey:SecretKey(pair.key),aad:[1,purpose]);

Future<void> sendPocket(PocketPair pair, String name, Uint8List bytes) async {
  if (bytes.isEmpty || bytes.length > pocketLimit) throw const FormatException();
  final plain = (BytesBuilder(copy:false)..add(utf8.encode(_safeName(name)))..addByte(0)..add(bytes)).takeBytes();
  final wire = await _encrypt(pair,plain,1);
  final socket = await Socket.connect(InternetAddress(pair.host),pair.port,timeout:const Duration(seconds:8));
  try {
    await _write(socket,wire);
    final reply = await _decrypt(pair,await _read(socket,60),2);
    if (base64.encode(reply) != base64.encode(hashes.sha256.convert(wire).bytes)) {
      throw const FormatException('Missing receipt');
    }
  } finally {
    socket.destroy();
  }
}

Future<void> cleanPocketTemps(Directory directory) async {
  final cutoff=DateTime.now().subtract(const Duration(hours:1));
  await for(final entry in directory.list(followLinks:false)){
    if(entry is! File || !RegExp(r'^\.[a-zA-Z0-9_-]{12}\.part
  final Directory directory;
  final void Function(String) notify;
  final Future<bool> Function()? ready;
  PocketInbox(this.directory,this.notify,{this.ready});
  ServerSocket? _server;
  Socket? _client;
  Timer? _expiry;
  bool get running => _server != null;
  Future<PocketPair> start(InternetAddress address,{Duration duration=const Duration(minutes:5)}) async {
    await stop();
    await directory.create(recursive:true);
    final server = await ServerSocket.bind(address,0,backlog:2);
    _server=server;
    final pair=PocketPair(address.address,server.port,_bytes(32));
    _expiry=Timer(duration,(){
      stop();
      notify('Pairing expired. Start again.');
    });
    server.listen((socket) async {
      if (_server != server || _client != null) {socket.destroy();return;}
      _client=socket;
      File? temp;
      bool committed=false;
      try {
        final wire=await _read(socket,pocketLimit+209).timeout(const Duration(seconds:60));
        final data=await _decrypt(pair,wire,1);
        final end=data.indexOf(0);
        if (end<1 || data.length-end-1>pocketLimit || end==data.length-1) throw const FormatException();
        final name=_safeName(utf8.decode(data.sublist(0,end)));
        if (ready!=null && !await ready!()) throw StateError('Storage or power');
        if (_server!=server) return;
        final tag=base64Url.encode(_bytes(9));
        temp=File('${directory.path}/.$tag.part');
        await temp.writeAsBytes(data.sublist(end+1),flush:true);
        if (_server!=server) return;
        final target=File('${directory.path}/${tag}_$name');
        if (await target.exists() || _server!=server) throw StateError('Unavailable');
        temp.renameSync(target.path);
        committed=true;
        final receipt=await _encrypt(pair,hashes.sha256.convert(wire).bytes,2);
        await _write(socket,receipt);
        await socket.close();
      } catch (_) {
        if (!committed && _server==server) notify('Transfer failed. Check pairing, battery and free space.');
      } finally {
        if (temp!=null && await temp.exists()) {
          try {await temp.delete();} catch (_) {}
        }
        socket.destroy();
        if (_client==socket) _client=null;
        if (committed && _server==server) {
          await stop();
          notify('Saved to Pocket inbox. Receiver stopped.');
        }
      }
    },onError:(Object error){
      if (_server==server) {stop();notify('Receiver stopped. Check Wi-Fi.');}
    });
    return pair;
  }

  Future<void> stop() async {
    _expiry?.cancel();
    final server=_server;
    _server=null;
    _client?.destroy();
    _client=null;
    await server?.close();
  }
}
).hasMatch(entry.uri.pathSegments.last))continue;
    try{
      if((await entry.lastModified()).isBefore(cutoff))await entry.delete();
    }on FileSystemException{continue;}
  }
}

class PocketInbox {
  final Directory directory;
  final void Function(String) notify;
  final Future<bool> Function()? ready;
  PocketInbox(this.directory,this.notify,{this.ready});
  ServerSocket? _server;
  Socket? _client;
  Timer? _expiry;
  bool get running => _server != null;
  Future<PocketPair> start(InternetAddress address,{Duration duration=const Duration(minutes:5)}) async {
    await stop();
    await directory.create(recursive:true);
    final server = await ServerSocket.bind(address,0,backlog:2);
    _server=server;
    final pair=PocketPair(address.address,server.port,_bytes(32));
    _expiry=Timer(duration,(){
      stop();
      notify('Pairing expired. Start again.');
    });
    server.listen((socket) async {
      if (_server != server || _client != null) {socket.destroy();return;}
      _client=socket;
      File? temp;
      bool committed=false;
      try {
        final wire=await _read(socket,pocketLimit+209);
        final data=await _decrypt(pair,wire,1);
        final end=data.indexOf(0);
        if (end<1 || data.length-end-1>pocketLimit || end==data.length-1) throw const FormatException();
        final name=_safeName(utf8.decode(data.sublist(0,end)));
        if (ready!=null && !await ready!()) throw StateError('Storage or power');
        if (_server!=server) return;
        final tag=base64Url.encode(_bytes(9));
        temp=File('${directory.path}/.$tag.part');
        await temp.writeAsBytes(data.sublist(end+1),flush:true);
        if (_server!=server) return;
        final target=File('${directory.path}/${tag}_$name');
        if (await target.exists() || _server!=server) throw StateError('Unavailable');
        temp.renameSync(target.path);
        committed=true;
        final receipt=await _encrypt(pair,hashes.sha256.convert(wire).bytes,2);
        await _write(socket,receipt);
        await socket.close();
      } catch (_) {
        if (!committed && _server==server) notify('Transfer failed. Check pairing, battery and free space.');
      } finally {
        if (temp!=null && await temp.exists()) {
          try {await temp.delete();} catch (_) {}
        }
        socket.destroy();
        if (_client==socket) _client=null;
        if (committed && _server==server) {
          await stop();
          notify('Saved to Pocket inbox. Receiver stopped.');
        }
      }
    },onError:(Object error){
      if (_server==server) {stop();notify('Receiver stopped. Check Wi-Fi.');}
    });
    return pair;
  }

  Future<void> stop() async {
    _expiry?.cancel();
    final server=_server;
    _server=null;
    _client?.destroy();
    _client=null;
    await server?.close();
  }
}
