import 'dart:io';
import 'package:bharatbox/easy.dart';
import 'package:bharatbox/media_session.dart';
import 'package:bharatbox/pocket.dart';
import 'package:flutter_test/flutter_test.dart';

void main(){
  test('USB auto-selection respects choice and never silently switches after removal',(){
    expect(chooseStorage(['phone','usb'],'phone',false),'usb');
    expect(chooseStorage(['phone','usb'],'phone',true),'phone');
    expect(chooseStorage(['phone','usb','sd'],'',false),'');
    expect(chooseStorage(['phone'],'usb',false),'usb');
  });
  test('Drive check fails closed and cleans probes',() async {
    final root=await Directory.systemTemp.createTemp('cloud');
    try{
      await expectLater(checkStorage(root,1),throwsStateError);
      await checkStorage(root,100000000);
      expect(root.listSync(),isEmpty);
      await expectLater(checkStorage(Directory('${root.path}/gone'),100000000),throwsStateError);
    }finally{await root.delete(recursive:true);}
  });
  test('Approved Android media is verified, staged once, then cleaned',() async {
    final root=await Directory.systemTemp.createTemp('cloud');
    final inbox=PocketInbox(Directory('${root.path}/usb'),(_){});
    try{
      final pair=await inbox.start(InternetAddress.loopbackIPv4,batch:true);
      bool active=true;
      final session=MediaSession(root,pair,DateTime.now().add(const Duration(minutes:3)),()=>active);
      final cache=File('${root.path}/temp');
      int staged=0;
      Future<File> stage(String id){staged++;return cache.writeAsBytes([1,2,3]);}
      final rows=[{'id':'doc','name':'घर.jpg','size':3,'modified':10}];
      await session.backupSelected(rows,stage);
      await session.backupSelected(rows,stage);
      expect(session.sent,1);
      expect(staged,1);
      expect(cache.existsSync(),false);
      expect((inbox.directory.listSync().single as File).readAsBytesSync(),[1,2,3]);
      rows.first['size']=4;
      await expectLater(session.backupSelected(rows,stage),throwsStateError);
      expect(cache.existsSync(),false);
      active=false;
      await session.backupSelected(rows,stage);
      expect(staged,2);
    }finally{await inbox.stop();await root.delete(recursive:true);}
  });
}