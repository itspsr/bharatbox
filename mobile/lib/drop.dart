import 'dart:convert';
import 'dart:io';
import 'dart:math';
import 'package:crypto/crypto.dart';
import 'package:file_picker/file_picker.dart';
import 'package:material_ui/material_ui.dart';

class DropTarget {
  final Uri address;
  final String pin;
  final String access;
  DropTarget(this.address,this.pin,this.access);

  factory DropTarget.parse(String value) {
    final parts=value.split(':');
    if(parts.length!=6 || parts[0]!='bbdrop'||parts[1]!='v1') throw const FormatException();
    final ip=InternetAddress.tryParse(parts[2]);
    final port=int.tryParse(parts[3]);
    if(ip==null||ip.type!=InternetAddressType.IPv4||ip.address!=parts[2]||port==null||port<1||port>65535||
        !RegExp(r'^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)').hasMatch(ip.address)||
        !RegExp(r'^[a-f0-9]{64}$').hasMatch(parts[4])||!RegExp(r'^[a-f0-9]{48}$').hasMatch(parts[5])) {
      throw const FormatException();
    }
    return DropTarget(Uri(scheme:'https',host:ip.address,port:port),parts[4],parts[5]);
  }
}

class PhotoDrop extends StatefulWidget {
  final DropTarget target;
  const PhotoDrop(this.target,{super.key});
  @override
  State<PhotoDrop> createState()=>_PhotoDropState();
}

class _PhotoDropState extends State<PhotoDrop> {
  late final HttpClient client;
  bool busy=false;
  String status='Apne computer ka QR hi scan karein.';
  File? file;
  String? id;
  @override
  void initState(){
    super.initState();
    client=HttpClient(context:SecurityContext(withTrustedRoots:false))
      ..findProxy=((_) => 'DIRECT')
      ..connectionTimeout=const Duration(seconds:12)
      ..badCertificateCallback=(cert,host,port)=>host==widget.target.address.host&&port==widget.target.address.port&&sha256.convert(cert.der).toString()==widget.target.pin;
  }
  @override
  void dispose(){client.close(force:true);super.dispose();}
  Future<Map> send(String path,[List<int>? bytes,int offset=0]) async {
    final req=await client.openUrl(bytes==null?'GET':'POST',widget.target.address.resolve(path));
    req.followRedirects=false;
    req.headers.set('Authorization','Bearer ${widget.target.access}');
    req.headers.set('X-Offset',offset);
    if(bytes!=null){req.contentLength=bytes.length;req.add(bytes);}
    final res=await req.close().timeout(const Duration(seconds:40));
    if(res.statusCode!=200) throw const HttpException('Transfer unavailable');
    return jsonDecode(await utf8.decoder.bind(res).join()) as Map;
  }
  Future<void> upload() async{
    setState(()=>busy=true);
    try{
      if(file==null){
        final path=(await FilePicker.platform.pickFiles(type:FileType.custom,allowedExtensions:['jpg','jpeg','webp','png','mp4']))?.files.single.path;
        if(path==null||!mounted)return;
        file=File(path);
      }
      final source=file!;
      final size=await source.length();
      if(size<1||size>1000000000){file=null;throw const FormatException();}
      if(mounted)setState(()=>status='File check ho rahi hai…');
      final digest=(await sha256.bind(source.openRead()).first).toString();
      final info={'name':source.uri.pathSegments.last,'size':size,'sha':digest};
      try {
        id=(await send('/new',utf8.encode(jsonEncode({...info,if(id!=null)'resume':id}))))['id'] as String;
      } on HttpException {
        if(id==null)rethrow;
        id=(await send('/new',utf8.encode(jsonEncode(info))))['id'] as String;
      }
      final path='/part/$id';
      var offset=(await send(path))['offset'] as int;
      while(offset<size&&mounted){
        final end=min(size,offset+2097152);
        final bytes=await source.openRead(offset,end).fold<List<int>>(<int>[],(b,c)=>b..addAll(c));
        final result=await send(path,bytes,offset);
        if(result['offset']!=end)throw const FormatException();
        offset=end;
        if(mounted)setState(()=>status='Backup · ${offset*100~/size}%');
      }
      if(mounted)setState((){status='Saved · computer par check karo';file=null;id=null;});
    }catch(_){
      if(mounted)setState(()=>status='Connection aur file size check karo. QR expire hua toh dobara scan karo.');
    }finally{if(mounted)setState(()=>busy=false);}
  }
  @override
  Widget build(BuildContext context)=>Scaffold(appBar:AppBar(title:const Text('Photo Drop')),body:SafeArea(child:ListView(padding:const EdgeInsets.all(24),children:[
    Text(widget.target.address.host),Text(status),const SizedBox(height:16),
    FilledButton(onPressed:busy?null:upload,child:Text(file==null?'Photo ya video chuno':'Retry')),
    const Text('App khula rakho · JPG, PNG, WebP, MP4 · 1 GB'),
  ])));
}
