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
  final rows = <Map<String,dynamic>>[];
  final files = <String,Uint8List>{};
  Map pending = {};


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
    files.clear();
    rows.clear();
    pending = {};
    _data.clear();
    super.close();
  }

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    http.StreamedResponse reply(int status, [Object data = const {}, String? cookie]) =>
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
    if (route == 'GET /api/drive/items') {
      return reply(200, rows.where((r)=>r['parent_id']==request.url.queryParameters['parent']).toList());
    }
    if(route=='GET /api/collections'){
      final items=<Map>[];
      for(final row in rows.reversed.where((r)=>r['kind']=='file')){
        final name=row['name'].toString().toLowerCase();
        final ext=name.split('.').last;
        final media=['jpg','jpeg','gif','webp','png'].contains(ext) ? 'photo' :
          ['mov','mp4','mkv','avi','3gp','webm','m4v'].contains(ext) ? 'video' :
          ['pdf','doc','docx','ppt','pptx','xls','xlsx','rtf','txt','csv','odt'].contains(ext) ? 'document' : '';
        if(media.isEmpty) continue;
        final manual=List<String>.from(row['manual']??[]);
        items.add({...row,'media':media,'manual':manual,'labels':[
          ...manual, if(name.contains('selfie')) 'selfies',
          if(name.contains('portrait')) 'portraits',if(name.startsWith('scan')) 'documents'
        ]});
      }
      return reply(200,items);
    }
    final mark=RegExp(r'^PUT /api/collections/(\d+)/(favourites|selfies|portraits|documents)$').firstMatch(route);
    if(mark!=null){
      final row=rows.firstWhere((r)=>r['id']==mark[1]);
      final tags=List<String>.from(row['manual']??[]);
      tags.remove(mark[2]);
      if(jsonDecode(utf8.decode(bytes))['enabled']==true) tags.add(mark[2]!);
      row['manual']=tags;
      return reply(200);
    }
    if (route == 'GET /api/photos') {
      return reply(200,rows.reversed.where((r)=>r['kind']=='file' &&
        RegExp(r'\.(jpe?g|png|webp|gif)$',caseSensitive:false).hasMatch(r['name'])).toList());
    }
    final match = RegExp(r'^GET /api/(?:drive/files/(\d+)|photos/(\d+)/image)$').firstMatch(route);
    if (match != null) {
      final data = files[match[1] ?? match[2]];
      return data == null ? reply(404) : http.StreamedResponse(Stream.value(data),200);
    }
    if (route == 'POST /api/drive/uploads' || route == 'POST /api/drive/folders') {
      pending = jsonDecode(utf8.decode(bytes));
      _size = 0;
      if (rows.any((r)=>r['parent_id']==pending['parent'] && r['name'].toLowerCase()==pending['name'].toLowerCase())) return reply(409);
      if (route.endsWith('folders')) {
        rows.add({'id':rows.length.toString(),'parent_id':pending['parent'],'kind':'folder','name':pending['name']});
        return reply(201,rows.last);
      }

      final size = jsonDecode(utf8.decode(bytes))['bytes'] as int;
      if (size <= 0 || size > limit || files.values.fold<int>(size,(n,f)=>n+f.length)>3*limit) return reply(413);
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
      final id = rows.length.toString();
      files[id] = photo!;
      rows.add({'id':id,'digest':sha256.convert(photo!).toString(),'name':pending['name'],'kind':'file','bytes':_size,'parent_id':pending['parent']});
      _size = 0;
      return reply(200);
    }
    return reply(400);
  }
}
