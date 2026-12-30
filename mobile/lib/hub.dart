part of 'pocket.dart';

const hubPage=r'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Storage Hub · BharatBox</title>
<style>
*{box-sizing:border-box}body{background:#0c1918;color:#e8f6ef;font:16px/1.55 system-ui;margin:auto;padding:4vw;max-width:980px}header,nav,.file{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}header b{font-size:22px}small,a{color:#99e6be}section{margin:32px 0;background:#16332d;padding:clamp(18px,4vw,42px);border-radius:24px}h1{font-size:clamp(30px,6vw,54px);letter-spacing:-.05em;margin:0}button,input,.pick{font:inherit;background:#a3efc2;color:#11251e;border:0;border-radius:12px;padding:12px 16px;font-weight:650;cursor:pointer}input[type=search]{min-width:0;width:100%;background:#1c312e;color:white}button:disabled{opacity:.5}nav{justify-content:flex-start}.file{border-bottom:1px solid #34504a;padding:15px 0}.file span{flex:1;min-width:140px;overflow-wrap:anywhere}progress{accent-color:#86e7b1;width:100%}#msg{overflow-wrap:anywhere}video,img{width:100%;max-height:50vh;object-fit:contain}dialog{width:min(800px,95vw);background:#162f29;border:none;border-radius:14px}dialog::backdrop{background:#000c}
</style>
<header><b>BharatBox</b><small>POCKET SERVER · LOCAL WI-FI</small></header>
<section><h1>Storage Hub</h1><p id="usage">Connecting to your phone…</p>
<div id="vitals" style="display:flex;flex-wrap:wrap;gap:8px 20px;margin-bottom:16px"></div>
<nav><button id="add">Upload files</button><button id="tree">Upload folder</button><button id="refresh">Refresh</button></nav>
<input id="files" type="file" multiple hidden><input id="folder" type="file" webkitdirectory multiple hidden>
<p id="msg" role="status">512 MiB per file · Keep this tab open while uploading.</p><progress id="bar" hidden></progress>
<small>Private link · Local HTTP is unencrypted. Stop the receiver when finished.</small></section>
<input id="query" type="search" aria-label="Search files and folders" placeholder="Search files and folders">
<section id="mediaSection" hidden><h2>Media</h2><div id="mediaGrid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px"></div></section>
<div id="list"></div><dialog><button id="close">Close</button><div id="media"></div></dialog>
<script>
const el=id=>document.getElementById(id),base=location.pathname;
const size=n=>(n/1048576).toFixed(1)+' MiB';
async function pollVitals(){
 const panel=el('vitals');
 try{
  const response=await fetch(base+'/vitals',{cache:'no-store'});
  if(!response.ok)throw Error();
  const data=await response.json();
  panel.replaceChildren(...Object.entries(data).map(([name,value])=>{
   const cell=document.createElement('small');
   cell.textContent=name+' · '+value;
   return cell;
  }));
 }catch{panel.textContent='Vitals offline';}
 setTimeout(pollVitals,4000);
}
pollVitals();
let entries=[];
function render(){
 const grid=el('mediaGrid');grid.replaceChildren();
 const media=entries.filter(f=>f.type);
 el('mediaSection').hidden=!media.length;
 for(const f of media){
  const card=document.createElement('button');card.style.cssText='padding:6px;text-align:left';
  const node=document.createElement(f.type.startsWith('video')?'video':'img');
  node.src=base+'/item/'+f.id+'?view=1';node.preload='metadata';node.loading='lazy';
  node.style.cssText='width:100%;height:110px;object-fit:cover;border-radius:8px';
  const cap=document.createElement('small');cap.textContent=f.name.split('/').pop();
  card.append(node,cap);
  card.onclick=()=>{const view=document.createElement(f.type.startsWith('video')?'video':'img');view.controls=true;view.src=node.src;el('media').replaceChildren(view);document.querySelector('dialog').showModal()};
  grid.append(card);
 }
 const list=el('list');list.replaceChildren();
 const found=entries.filter(f=>f.name.toLowerCase().includes(el('query').value.toLowerCase()));
 if(!found.length)list.textContent='No matching files.';
 for(const f of found){
  const row=document.createElement('div');row.className='file';
  const label=document.createElement('span');label.textContent=f.name;
  const link=document.createElement('a');link.download=f.name.split('/').pop();link.href=base+'/item/'+f.id;link.textContent='Download';
  row.append(label,size(f.size));
  if(f.type){
   const view=document.createElement('button');view.textContent='Preview';
   view.onclick=()=>{const node=document.createElement(f.type.startsWith('video')?'video':'img');node.controls=true;node.src=link.href+'?view=1';el('media').replaceChildren(node);document.querySelector('dialog').showModal()};
   row.append(view)
  }
  row.append(link);list.append(row)
 }
}
async function refresh(){
 try{
 const res=await fetch(base+'/list',{cache:'no-store'});if(!res.ok)throw Error();
 const data=await res.json();entries=data.files;render();
 el('usage').textContent=entries.length+' files · '+size(data.free)+' free on selected storage';
 }catch{entries=[];render();el('usage').textContent='Storage offline or session ended. Check your phone.'}
}
async function upload(input){
 const queue=Array.from(input.files);input.value='';if(!queue.length)return;
 el('add').disabled=el('tree').disabled=true;
 const bar=el('bar');bar.hidden=false;bar.max=queue.length;bar.value=0;
 let failed=0,partial=0;
 for(const f of queue){
  const name=f.webkitRelativePath||f.name;
  el('msg').textContent='Sending '+name;
  try{
   if(f.size<1||f.size>536870912)throw Error();
   const r=await fetch(base+'/upload',{method:'POST',headers:{'X-Pocket-Name':encodeURIComponent(name)},body:f});
   if(r.status===202){partial++;continue;}if(!r.ok)throw Error();
  }catch{failed++}
  bar.value++;
 }
 el('msg').textContent=(queue.length-failed)+' saved · '+partial+' missing second copy · '+failed+' skipped or failed. Existing paths are preserved.';
 el('add').disabled=el('tree').disabled=false;bar.hidden=true;await refresh();
}
el('add').onclick=()=>el('files').click();el('tree').onclick=()=>el('folder').click();
for(const id of ['files','folder'])el(id).onchange=()=>upload(el(id));
el('refresh').onclick=refresh;el('query').oninput=render;el('close').onclick=()=>document.querySelector('dialog').close();
document.querySelector('dialog').onclose=()=>el('media').replaceChildren();
refresh();
</script></html>''';

String pocketName(File file)=>file.path.contains('/pocket/Shared/')?file.uri.pathSegments.last:file.uri.pathSegments.last.replaceFirst(RegExp(r'^(?:[a-f0-9]{64}|[a-zA-Z0-9_-]{12})_'),'');
String _mime(String name)=>const {
  'jpg':'image/jpeg','jpeg':'image/jpeg','png':'image/png','webp':'image/webp',
  'mp4':'video/mp4','webm':'video/webm'
}[name.split('.').last.toLowerCase()]??'';

Future<void> _mirror(File file,Directory? second,bool Function() active) async {
  if(second==null)return;
  if(!await second.exists())throw StateError('Missing second drive');
  final tag=base64Url.encode(_bytes(9));
  final baseName=file.uri.pathSegments.last;
  final mirrorName=RegExp(r'^[a-f0-9]{64}_').hasMatch(baseName)?baseName:'${tag}_${pocketName(file)}';
  final target=File('${second.path}/$mirrorName');
  final type=await FileSystemEntity.type(target.path,followLinks:false);
  if(type!=FileSystemEntityType.notFound){
    if(type==FileSystemEntityType.file&&await target.length()==await file.length()){
      final original=await hashes.sha256.bind(file.openRead()).single;
      final existing=await hashes.sha256.bind(target.openRead()).single;
      if(original==existing)return;
    }
    throw StateError('Second drive already has a different copy');
  }
  final tmp=File('${second.path}/.$tag.part');
  await tmp.create(exclusive:true);
  try{
    final out=await tmp.open(mode:FileMode.write);
    try{
      await for(final chunk in file.openRead()){
        if(!active())throw StateError('Stopped');
        await out.writeFrom(chunk);
      }
      await out.flush();
    }finally{await out.close();}
    final a=await hashes.sha256.bind(file.openRead()).single;
    final b=await hashes.sha256.bind(tmp.openRead()).single;
    if(a!=b||!active())throw StateError('Copy incomplete');
    if(await FileSystemEntity.type(target.path,followLinks:false)!=FileSystemEntityType.notFound)throw StateError('Second drive destination changed');
    await tmp.rename(target.path);
  }finally{if(await tmp.exists())await tmp.delete();}
}

extension _Browser on PocketInbox {
  Future<void> _manage(InternetAddress address,Directory? second) async {
    final server=await HttpServer.bind(address,0);
    _web=server;
    final base='/${base64Url.encode(_bytes(24))}';
    dashboard='http://${address.address}:${server.port}$base';
    bool active()=>_web==server;
    var index=<String,File>{};
    var writing=false;
    server.listen((request) async {
      final out=request.response;
      final path=request.uri.path;
      try{
        out.headers.set('Cache-Control','no-store');
        out.headers.set('Referrer-Policy','no-referrer');
        out.headers.set('X-Content-Type-Options','nosniff');
        out.headers.set('X-Frame-Options','DENY');
        if(!active()||!(path==base||path.startsWith('$base/'))){out.statusCode=404;return;}
        if(!requireRole(request))return;
        final role=roleFor(request);
        if(request.method=='GET'&&path=='$base/api/vitals'){
          out.headers.contentType=ContentType.json;
          out.write(jsonEncode({'vitals':_live,'received':received,'total':total}));
          return;
        }
        if(request.method=='POST'&&path=='$base/mcp'){
          if(role!='owner'){out.statusCode=403;return;}
          final body=await utf8.decoder.bind(request).join();
          final rpc=jsonDecode(body) as Map<String,dynamic>;
          final method=rpc['method'];
          Object? result;
          if(method=='tools/list'){
            result={'tools':[
              {'name':'bharatbox_vitals','description':'Live phone vitals from Pocket Server','inputSchema':{'type':'object','properties':{}}},
              {'name':'bharatbox_files','description':'List Pocket inbox file names and sizes','inputSchema':{'type':'object','properties':{}}},
            ]};
          }else if(method=='tools/call'){
            final name=(rpc['params'] as Map?)?['name'];
            if(name=='bharatbox_vitals'){
              result={'content':[{'type':'text','text':jsonEncode(_live)}]};
            }else if(name=='bharatbox_files'){
              final names=<String>[];
              await for(final f in directory.list(recursive:true,followLinks:false)){
                if(f is File&&!f.uri.pathSegments.last.startsWith('.'))names.add('${pocketName(f)} · ${await f.length()} bytes');
              }
              result={'content':[{'type':'text','text':names.join('\n')}]};
            }else{out.statusCode=400;return;}
          }else if(method=='initialize'){
            result={'protocolVersion':'2024-11-05','serverInfo':{'name':'bharatbox-pocket','version':'1.0'},'capabilities':{'tools':{}}};
          }else{out.statusCode=400;return;}
          out.headers.contentType=ContentType.json;
          out.write(jsonEncode({'jsonrpc':'2.0','id':rpc['id'],'result':result}));
          return;
        }
        if(request.method=='GET'&&path==base){
          out.headers.contentType=ContentType.html;
          out.write(hubPage);
          return;
        }
        if(request.method=='GET'&&path=='$base/vitals'){
          out.headers.contentType=ContentType.json;
          out.write(jsonEncode(_live));
          return;
        }
        if(!await directory.exists()||!active()){out.statusCode=503;return;}
        if(request.method=='GET'&&path=='$base/list'){
          final items=<Map<String,Object>>[];
          final next=<String,File>{};
          await for(final f in directory.list(recursive:true,followLinks:false)){
            if(!active())return;
            if(f is! File)continue;
            final rel=f.path.substring(directory.path.length+1);
            if(rel.split('/').any((s)=>s.startsWith('.')))continue;
            final id=hashes.sha256.convert(utf8.encode(rel)).toString();
            next[id]=f;
            items.add({'id':id,'name':rel.contains('/')?rel:pocketName(f),'size':await f.length(),'type':_mime(rel)});
          }
          index=next;
          out.headers.contentType=ContentType.json;
          out.write(jsonEncode({'files':items,'free':await space?.call()??0}));
          return;
        }
        if(request.method=='GET'&&path.startsWith('$base/item/')){
          final file=index[path.substring(base.length+6)];
          if(file==null||await file.resolveSymbolicLinks()!='${await directory.resolveSymbolicLinks()}${file.path.substring(directory.path.length)}'){out.statusCode=404;return;}
          final mime=_mime(file.path);
          if(request.uri.query=='view=1'&&mime.isNotEmpty){
            out.headers.contentType=ContentType.parse(mime);
          }else{
            out.headers.contentType=ContentType.binary;
            out.headers.set('Content-Disposition',"attachment; filename*=UTF-8''${Uri.encodeComponent(pocketName(file))}");
          }
          final length=await file.length();
          var start=0,end=length;
          final range=request.headers.value('range');
          out.headers.set('Accept-Ranges','bytes');
          if(range!=null){
            final match=RegExp(r'^bytes=(\d+)-(\d*)$').firstMatch(range);
            start=int.tryParse(match?[1]??'')??-1;
            end=min(length,(int.tryParse(match?[2]??'')??(length-1))+1);
            if(start<0||start>=end){out.statusCode=416;return;}
            out.statusCode=206;
            out.headers.set('Content-Range','bytes $start-${end-1}/$length');
          }
          out.contentLength=end-start;
          await out.addStream(file.openRead(start,end));
          return;
        }
        if(request.method!='POST'||path!='$base/upload'){out.statusCode=404;return;}
        if(role!='owner'){out.statusCode=403;return;}
        if(writing){out.statusCode=409;return;}
        final length=request.contentLength;
        if(length<1||length>pocketBrowserLimit){out.statusCode=413;return;}
        final parts=Uri.decodeComponent(request.headers.value('X-Pocket-Name')??'').split('/').map(_safeName).toList();
        if(parts.length>24){out.statusCode=400;return;}
        writing=true;
        try{
          if((ready!=null&&!await ready!())||(space!=null&&await space!()<length+16777216)){out.statusCode=507;return;}
          var parent=directory;
          for(final name in ['Shared',...parts.take(parts.length-1)]){
            parent=Directory('${parent.path}/$name');
            await parent.create();
            if(await parent.resolveSymbolicLinks()!='${await directory.resolveSymbolicLinks()}${parent.path.substring(directory.path.length)}')throw const FormatException();
          }
          final dest=File('${parent.path}/${parts.last}');
          if(await FileSystemEntity.type(dest.path,followLinks:false)!=FileSystemEntityType.notFound){out.statusCode=409;return;}
          final tmp=File('${directory.path}/.${base64Url.encode(_bytes(9))}.part');
          await tmp.create(exclusive:true);
          try{
            final sink=await tmp.open(mode:FileMode.write);
            try{
              var written=0,nextCheck=4*1024*1024;
              await for(final bytes in request.timeout(const Duration(seconds:60))){
                if(!active() || written+bytes.length>length)throw StateError('Interrupted');
                if(written+bytes.length>=nextCheck){
                  if((ready!=null&&!await ready!())||
                      (space!=null&&await space!()<length-written+16777216)){
                    out.statusCode=507;
                    return;
                  }
                  nextCheck=written+bytes.length+4*1024*1024;
                }
                if(!active())throw StateError('Stopped');
                await sink.writeFrom(bytes);
                written+=bytes.length;
              }
              await sink.flush();
            }finally{await sink.close();}
            if(await tmp.length()!=length||!active()||(ready!=null&&!await ready!())||
                await FileSystemEntity.type(dest.path,followLinks:false)!=FileSystemEntityType.notFound||
                !active())throw StateError('Interrupted');
            await tmp.rename(dest.path);
            try{
              await _mirror(dest,second,active);
              if(active())notify('Browser upload saved');
            }catch(_){
              if(active())notify('Primary saved. Second copy failed.');
              out.statusCode=202;
              return;
            }
            out.statusCode=201;
          }finally{if(await tmp.exists())await tmp.delete();}
        }finally{writing=false;}
      }catch(e){
        try{out.statusCode=e is FormatException?400:503;}catch(_){}
      }finally{try{await out.close();}catch(_){out.done.ignore();}}
    });
  }
}
