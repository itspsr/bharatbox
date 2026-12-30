import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';
import 'dart:typed_data';
import 'package:crypto/crypto.dart' as hashes;
import 'package:cryptography/cryptography.dart';

part 'hub.dart';

// Version 2 encodes each chunk offset in four bytes. Stay within FAT32 too.
const pocketLimit = 0xffffffff;
const pocketBrowserLimit = 512 * 1024 * 1024;

Duration pocketWindow({required bool extended, required bool browser}) =>
    Duration(minutes: extended && !browser ? 120 : 30);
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
  String get code => 'bb-pocket:2:$host:$port:${base64Url.encode(key)}';
  static PocketPair parse(String code) {
    final parts = code.split(':');
    if (parts.length != 5 || parts[0] != 'bb-pocket' || parts[1] != '2' ||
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

Future<void> _write(Socket socket, List<int> data) async {
  socket.add((ByteData(4)..setUint32(0,data.length)).buffer.asUint8List());
  socket.add(data);
  await socket.flush().timeout(const Duration(seconds:30));
}

Future<List<int>> _encrypt(PocketPair pair, List<int> data, int purpose) async {
  final box = await _cipher.encrypt(data,secretKey:SecretKey(pair.key),
      nonce:_bytes(12),aad:[2,purpose]);
  return box.concatenation();
}

Future<List<int>> _decrypt(PocketPair pair, List<int> data, int purpose) =>
    _cipher.decrypt(SecretBox.fromConcatenation(data,nonceLength:12,macLength:16),
      secretKey:SecretKey(pair.key),aad:[2,purpose]);

Future<void> cleanPocketTemps(Directory directory) async {
  final now=DateTime.now();
  await for(final entry in directory.list(followLinks:false)){
    if(entry is! File || !RegExp(r'^\.(?:[a-zA-Z0-9_-]{12}|[a-f0-9]{64})\.part$').hasMatch(entry.uri.pathSegments.last))continue;
    try{
      // Keep digest-addressed QR partials across overnight reconnects.
      final retention=entry.uri.pathSegments.last.length==70
          ? const Duration(days:7) : const Duration(hours:1);
      if((await entry.lastModified()).isBefore(now.subtract(retention)))await entry.delete();
    }on FileSystemException{continue;}
  }
}

const pocketChunk = 512 * 1024;

Stream<Uint8List> _frames(Socket socket,Duration timeout) async* {
  final header=Uint8List(4);
  int at=0;
  Uint8List? frame;
  await for(final block in socket.timeout(timeout)){
    var pos=0;
    while(pos<block.length){
      final dst=frame??header;
      final n=min(dst.length-at,block.length-pos);
      dst.setRange(at,at+n,block,pos);
      pos+=n;
      at+=n;
      if(at!=dst.length)continue;
      at=0;
      if(frame==null){
        final length=ByteData.sublistView(header).getUint32(0);
        if(length<28 || length>pocketChunk+1024)throw const FormatException();
        frame=Uint8List(length);
      }else{
        yield frame;
        frame=null;
      }
    }
  }
}

class _Channel {
  final Socket socket;
  final PocketPair pair;
  final StreamIterator<Uint8List> frames;
  final Duration timeout;
  _Channel(this.socket,this.pair,{this.timeout=const Duration(seconds:90)})
      :frames=StreamIterator(_frames(socket,timeout));
  Future<List<int>> read(int kind) async {
    if(!await frames.moveNext().timeout(timeout+const Duration(seconds:10)))throw const FormatException('Disconnected');
    return _decrypt(pair,frames.current,kind);
  }
  Future<void> send(int kind,List<int> body) async =>
      _write(socket,await _encrypt(pair,body,kind));
  Future<void> close() async {
    socket.destroy();
    await frames.cancel();
  }
}

Future<void> sendPocketFile(PocketPair pair,String name,File source,
    {void Function(int,int)? progress}) async {
  final size=await source.length();
  if(size<1 || size>pocketLimit)throw const FormatException();
  final digest=(await hashes.sha256.bind(source.openRead()).single).toString();
  final stream=await source.open();
  _Channel? channel;
  try{
    final socket=await Socket.connect(InternetAddress(pair.host),pair.port,timeout:const Duration(seconds:10));
    // Slow removable disks may need time for the final hash and second copy.
    // Only the sender waits longer. Unauthenticated inbound sockets stay bounded.
    channel=_Channel(socket,pair,timeout:size>pocketBrowserLimit
        ? const Duration(minutes:15) : const Duration(seconds:90));
    final challenge=base64Url.encode(_bytes(18));
    await channel.send(1,utf8.encode(jsonEncode([_safeName(name),size,digest,challenge])));
    var offset=-1;
    while(true){
      final response=jsonDecode(utf8.decode(await channel.read(2))) as List;
      final next=response[1] as int;
      if(response.first!=challenge || next<0 || next>size ||
          (offset>=0 && next!=min(size,offset+pocketChunk)))throw const FormatException();
      progress?.call(next,size);
      if(next==size)return;
      offset=next;
      await stream.setPosition(offset);
      final bytes=await stream.read(min(size-offset,pocketChunk));
      if(bytes.length!=min(size-offset,pocketChunk))throw const FormatException('File changed');
      final packet=BytesBuilder(copy:false)
        ..add(utf8.encode(challenge))
        ..add((ByteData(4)..setUint32(0,offset)).buffer.asUint8List())
        ..add(bytes);
      await channel.send(3,packet.takeBytes());
    }
  }finally{
    await stream.close();
    await channel?.close();
  }
}

// Only formatted counters cross the browser boundary. Never publish paths or IDs.
class PocketVitals {
  Map<String, dynamic>? _previous;

  Map<String, String> sample(Map<String, dynamic> now, {int? freeBytes}) {
    final previous = _previous;
    _previous = now;
    int? delta(String key) {
      final a = previous?[key], b = now[key];
      return a is int && b is int && a >= 0 && b >= a ? b - a : null;
    }

    final ms = delta('elapsed') ?? 0;
    String rate(String key, double factor, String unit) {
      final change = delta(key);
      if (change == null || ms < 500 || ms > 30000) return '—';
      return '${(change * factor / ms).toStringAsFixed(1)}$unit';
    }

    String gib(dynamic n) => n is int && n >= 0
        ? '${(n / 1073741824).toStringAsFixed(2)} GiB' : '—';
    final battery = now['percent'], temp = now['temperature'];
    return {
      'Battery': battery is int ? '$battery%${now['charging'] == true ? " · charging" : ""}' : '—',
      'Battery temp': temp is num ? '${temp.toStringAsFixed(1)} °C' : '—',
      'RAM available': gib(now['availableRam']),
      'Drive free': gib(freeBytes),
      'App CPU (1 core)': rate('cpu', 100, '%'),
      'App receive': rate('rx', 1000 / 1024, ' KiB/s'),
      'App send': rate('tx', 1000 / 1024, ' KiB/s'),
    };
  }
}

class PocketInbox {
  Map<String, String> vitals = {};
  final _sampleAge = Stopwatch();
  void updateVitals(Map<String, String> values) {
    vitals = Map.unmodifiable(values);
    _sampleAge..reset()..start();
  }

  Map<String, String> get _live => _sampleAge.elapsed.inSeconds < 15 ? vitals : {};

  final Directory directory;
  final void Function(String) notify;
  final Future<bool> Function()? ready;
  final void Function(int,int)? progress;
  final Future<int> Function()? space;
  PocketInbox(this.directory,this.notify,{this.ready,this.progress,this.space});
  ServerSocket? _server;
  Socket? _client;
  Completer<void>? _clientFinished;
  HttpServer? _web;
  String? dashboard;
  String dashboardPassword='';
  String viewerPassword='';
  String apiToken=base64Url.encode(_bytes(24));
  final List<String> accessLog=[];
  void logAccess(HttpRequest request,String role){
    final now=DateTime.now();
    accessLog.insert(0,'${now.hour.toString().padLeft(2,'0')}:${now.minute.toString().padLeft(2,'0')} · ${request.connectionInfo?.remoteAddress.address??'?'} · $role · ${request.method}');
    if(accessLog.length>50)accessLog.removeLast();
  }
  /// Returns 'owner', 'viewer', or null when a password is set and wrong.
  /// With no password set, the private link itself is the key ('owner').
  String? roleFor(HttpRequest request){
    if(dashboardPassword.isEmpty&&viewerPassword.isEmpty)return 'owner'; // pragma: allowlist secret
    final auth=request.headers.value('authorization')??'';
    if(auth=='Bearer $apiToken')return 'owner';
    if(auth.startsWith('Basic ')){
      try{
        final decoded=utf8.decode(base64Decode(auth.substring(6)));
        final split=decoded.indexOf(':');
        if(split>0){
          final user=decoded.substring(0,split),pass=decoded.substring(split+1);
          if(user=='owner'&&dashboardPassword.isNotEmpty&&pass==dashboardPassword)return 'owner'; // pragma: allowlist secret
          if(user=='viewer'&&viewerPassword.isNotEmpty&&pass==viewerPassword)return 'viewer'; // pragma: allowlist secret
        }
      }catch(_){}
    }
    return null;
  }
  bool requireRole(HttpRequest request){
    final role=roleFor(request);
    if(role==null){
      request.response.statusCode=401;
      request.response.headers.set('WWW-Authenticate','Basic realm="BharatBox"');
      return false;
    }
    logAccess(request,role);
    return true;
  }
  int received=0,total=0;
  Timer? _expiry;
  bool get running=>_server!=null;

  Future<void> _status(InternetAddress address) async {
    final web=await HttpServer.bind(address,0);
    _web=web;
    final path='/'+base64Url.encode(_bytes(12));
    dashboard='http://${address.address}:${web.port}$path';
    web.listen((req) async {
      final out=req.response;
      try{
        out.headers.set('Cache-Control','no-store');
        out.headers.set('Referrer-Policy','no-referrer');
        if(req.method!='GET'||req.uri.path!=path){out.statusCode=404;return;}
        if(!requireRole(req))return;
        final percent=total==0?0:received*100~/total;
        out.headers.contentType=ContentType.html;
        out.write("""<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Pocket Server · BharatBox</title><style>
body{background:#0a2620;color:#f6fff9;font:18px system-ui;margin:12vh auto;padding:24px;max-width:590px}
main{padding:28px;background:#123f35;border-radius:24px}b{color:#a1f0c1}h1{font-size:36px}
progress{width:100%;height:22px;accent-color:#a1f0c1}small{color:#c9e4da}dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:14px}dt{font-size:14px;color:#b4d9cb}dd{margin:4px 0;font-weight:600}</style>
<main><b>BHARATBOX / POCKET SERVER</b><h1>${total==0?'Waiting for sender':'Transfer · $percent%'}</h1>
<progress value="$percent" max="100"></progress>
<p>${(received/1048576).toStringAsFixed(1)} / ${(total/1048576).toStringAsFixed(1)} MiB</p>
<dl>${_live.entries.map((e)=>'<div><dt>${htmlEscape.convert(e.key)}</dt><dd>${htmlEscape.convert(e.value)}</dd></div>').join()}</dl>
<small>Read-only · Refreshes every 3 seconds. Confirm final storage on the phone.</small></main>
<script>setInterval(async()=>{try{const r=await fetch(location.href,{cache:'no-store'});if(!r.ok)throw Error();const view=new DOMParser().parseFromString(await r.text(),'text/html');for(const tag of ['h1','p'])document.querySelector(tag).textContent=view.querySelector(tag).textContent;document.querySelector('dl').replaceChildren(...view.querySelector('dl').children);document.querySelector('small').textContent=view.querySelector('small').textContent;document.querySelector('progress').value=view.querySelector('progress').value}catch{document.querySelector('dl').replaceChildren();document.querySelector('small').textContent='Session closed or offline. Check the receiving phone.'}},3000)</script>""");
      }finally{try{await out.close();}on IOException{out.done.ignore();}}
    });
  }

  // Serve only the chosen snapshot. No directory routes, uploads or inbox access.
  Future<void> _host(InternetAddress address, Uint8List html) async {
    final page = Uint8List.fromList(html);
    final server = await HttpServer.bind(address, 0);
    _web = server;
    server.idleTimeout = const Duration(seconds: 10);
    final path = '/${base64Url.encode(_bytes(24))}/index.html';
    dashboard = 'http://${address.address}:${server.port}$path';
    server.listen((request) async {
      final out = request.response;
      try {
        out.headers.set('Cache-Control', 'no-store');
        out.headers.set('Referrer-Policy', 'no-referrer');
        out.headers.set('X-Content-Type-Options', 'nosniff');
        out.headers.set('Content-Security-Policy',
          "sandbox allow-scripts; default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; media-src data:; font-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
        if (_web != server || request.uri.path != path) {
          out.statusCode = 404;
        } else if (request.method != 'GET' && request.method != 'HEAD') {
          out.statusCode = 405;
          out.headers.set('Allow', 'GET, HEAD');
        } else {
          out.headers.contentType = ContentType.html;
          out.contentLength = page.length;
          if (request.method == 'GET') out.add(page);
        }
      } finally {
        try { await out.close(); } on IOException { /* browser left */ }
      }
    });
  }

  Future<void> _hostSite(InternetAddress address, Map<String,Uint8List> files) async {
    final server=await HttpServer.bind(address,0);
    _web=server;
    server.idleTimeout=const Duration(seconds:10);
    final base='/${base64Url.encode(_bytes(24))}';
    dashboard='http://${address.address}:${server.port}$base/';
    const types={'html':'text/html','css':'text/css','js':'text/javascript','json':'application/json','svg':'image/svg+xml','png':'image/png','jpg':'image/jpeg','jpeg':'image/jpeg','webp':'image/webp','gif':'image/gif','ico':'image/x-icon','txt':'text/plain','woff2':'font/woff2'};
    server.listen((request) async {
      final out=request.response;
      try{
        out.headers.set('Cache-Control','no-store');
        out.headers.set('Referrer-Policy','no-referrer');
        out.headers.set('X-Content-Type-Options','nosniff');
        var rel=request.uri.path;
        if(_web!=server||!(rel==base||rel.startsWith('$base/'))){out.statusCode=404;return;}
        rel=Uri.decodeComponent(rel.substring(base.length)).replaceFirst(RegExp(r'^/'),'');
        if(rel.isEmpty||rel.endsWith('/'))rel='${rel}index.html';
        if(rel.split('/').any((part)=>part=='..'||part.startsWith('.'))){out.statusCode=404;return;}
        final bytes=files[rel];
        if(bytes==null){out.statusCode=404;return;}
        if(request.method!='GET'&&request.method!='HEAD'){out.statusCode=405;return;}
        out.headers.contentType=ContentType.parse(types[rel.split('.').last.toLowerCase()]??'application/octet-stream');
        out.contentLength=bytes.length;
        if(request.method=='GET')out.add(bytes);
      }finally{try{await out.close();}on IOException{}}
    });
  }

  Future<PocketPair> start(InternetAddress address,{Duration duration=const Duration(minutes:30),bool web=false,bool manage=false,bool batch=false,Directory? second,Uint8List? site,Map<String,Uint8List>? siteFiles,String password='',String viewer=''}) async {
    dashboardPassword=password;viewerPassword=viewer;
    if(site!=null && (site.isEmpty || site.length>4194304 || web || manage)) throw ArgumentError("Choose one HTML page up to 4 MiB and no other browser mode");
    if(duration<=Duration.zero || duration>pocketWindow(extended:true,browser:manage||web||site!=null)){
      throw ArgumentError.value(duration,'duration');
    }
    await stop();
    await directory.create(recursive:true);
    final server=await ServerSocket.bind(address,0,backlog:2);
    _server=server;
    received=total=0;
    if(siteFiles!=null){
      try{await _hostSite(address,siteFiles);}catch(_){await stop();rethrow;}
    }else if(site!=null){
      try{await _host(address,site);}catch(_){await stop();rethrow;}
    }else if(manage){
      try{await _manage(address,second);}catch(_){await stop();rethrow;}
    }else if(web){
      try{await _status(address);}catch(_){await stop();rethrow;}
    }
    final pair=PocketPair(address.address,server.port,_bytes(32));
    _expiry=Timer(duration,(){stop();notify('Pairing expired. Start again.');});
    server.listen((socket) async {
      if(_server!=server || _client!=null){socket.destroy();return;}
      _client=socket;
      final finished=Completer<void>();
      _clientFinished=finished;
      final channel=_Channel(socket,pair);
      bool committed=false, copied=true;
      bool active()=>_server==server && _client==socket;
      try{
        final header=jsonDecode(utf8.decode(await channel.read(1))) as List;
        final name=_safeName(header[0] as String);
        final size=header[1] as int;
        final digest=header[2] as String;
        final challenge=header[3] as String;
        if(size<1 || size>pocketLimit || !RegExp(r'^[0-9a-f]{64}$').hasMatch(digest) ||
           utf8.encode(challenge).length!=24)throw const FormatException();
        if(ready!=null && !await ready!())throw StateError('Storage or power');
        if(!active())return;
        // A deterministic, content-verified destination makes a retried final ACK
        // idempotent, even after a receiver session or process restart. Different
        // original names remain distinct. Never trust a matching name alone.
        final target=File('${directory.path}/${digest}_$name');
        final type=await FileSystemEntity.type(target.path,followLinks:false);
        if(type!=FileSystemEntityType.notFound){
          if(type!=FileSystemEntityType.file || await target.length()!=size ||
              (await hashes.sha256.bind(target.openRead()).single).toString()!=digest){
            throw StateError('Existing copy does not match');
          }
          if(!active() || (ready!=null&&!await ready!()))return;
          total=received=size;
          progress?.call(size,size);
          committed=true;
          try{await _mirror(target,second,active);}catch(_){copied=false;}
          if(active()){
            await channel.send(2,utf8.encode(jsonEncode([challenge,size])));
            await socket.close();
          }
          return;
        }
        final temp=File('${directory.path}/.$digest.part');
        final tempType=await FileSystemEntity.type(temp.path,followLinks:false);
        if(tempType!=FileSystemEntityType.notFound&&tempType!=FileSystemEntityType.file)throw StateError('Unsafe partial path');
        var offset=tempType==FileSystemEntityType.file?await temp.length():0;
        if(offset>size)throw StateError('Unexpected partial length');
        if(offset!=size && offset%pocketChunk!=0){
          // A torn write cannot invalidate already flushed complete chunks.
          offset-=offset%pocketChunk;
          final partial=await temp.open(mode:FileMode.append);
          try{
            await partial.truncate(offset);
            await partial.flush();
          }finally{await partial.close();}
        }
        if(!await temp.exists())await temp.create(exclusive:true);
        if(space!=null&&await space!()<size-offset+16777216)throw StateError('Insufficient free storage');
        total=size;
        received=offset;
        while(offset<size){
          if(!active())return;
          await channel.send(2,utf8.encode(jsonEncode([challenge,offset])));
          final packet=Uint8List.fromList(await channel.read(3));
          if(packet.length!=28+min(pocketChunk,size-offset) ||
              utf8.decode(packet.sublist(0,24))!=challenge ||
              ByteData.sublistView(packet).getUint32(24)!=offset)throw const FormatException();
          if(ready!=null && !await ready!())throw StateError('Paused');
          if(space!=null&&await space!()<min(pocketChunk,size-offset)+16777216)throw StateError('Insufficient free storage');
          if(!active())return;
          await temp.writeAsBytes(Uint8List.sublistView(packet,28),mode:FileMode.append,flush:true);
          offset+=packet.length-28;
          if(!active())return;
          received=offset;
          progress?.call(offset,size);
        }
        final actual=await hashes.sha256.bind(temp.openRead()).single;
        if(!active())return;
        if(actual.toString()!=digest){await temp.delete();throw const FormatException('Checksum mismatch');}
        if(ready!=null&&!await ready!())throw StateError('Storage offline or power limit');
        if(!active())return;
        if(await FileSystemEntity.type(target.path,followLinks:false)!=FileSystemEntityType.notFound)throw StateError('Unavailable');
        temp.renameSync(target.path);
        committed=true;
        try{await _mirror(target,second,active);}catch(_){copied=false;}
        await channel.send(2,utf8.encode(jsonEncode([challenge,size])));
        await socket.close();
      }on StateError catch(error){
        if(active()&&!committed){
          notify(error.message=='Existing copy does not match'?
            'An existing inbox copy failed verification. Export or inspect it before retrying.':
            'Paused. Check storage or phone power; select the same file and scan again.');
        }
      }catch(_){
        if(active()&&!committed)notify('Paused. Select the same file and scan again to resume.');
      }finally{
        try{await channel.close();}finally{
          if(_client==socket)_client=null;
          finished.complete();
          if(_clientFinished==finished)_clientFinished=null;
        }
        if(committed && _server==server){
          if(!batch&&!manage)await stop();
          notify(copied?'Checksum verified · saved to Pocket inbox':'Primary saved. Second copy failed.');
        }
      }
    },onError:(Object error){
      if(_server==server){stop();notify('Receiver stopped. Check Wi-Fi.');}
    });
    return pair;
  }

  Future<void> stop() async {
    _expiry?.cancel();
    final server=_server,web=_web,finished=_clientFinished;
    _server=null;
    _web=null;
    dashboard=null;
    _client?.destroy();
    _client=null;
    await web?.close(force:true);
    await server?.close();
    // Do not reopen a partial file on a new session while the old writer is
    // still unwinding an interrupted write.
    await finished?.future;
  }
}
