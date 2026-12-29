import 'package:flutter/services.dart' show MethodChannel;
import 'package:material_ui/material_ui.dart';

const serverEdition = bool.fromEnvironment('BB_SERVER');

Future<void> openNativeServer(BuildContext context) async {
  final confirmed = await showDialog<bool>(context:context,builder:(ctx)=>AlertDialog(
    title:const Text('Home Server · Alpha'),
    content:const SingleChildScrollView(child:Text(
      'Use sample data on a trusted network. The server and this edition of BharatBox share app storage and permissions. Only install modules you trust. Keep the dashboard password private.\n\n'
      'Tap Start server on Overview. Stop it there before leaving the network. Returning to the cloud screen does not stop services. The server PIN covers server screens only.\n\n'
      'Includes Homedroid 2.1.1 (GPL-3.0) by sudiptacmd and contributors. See the source and license notices shipped with this build.')),
    actions:[
      TextButton(onPressed:()=>Navigator.pop(ctx,false),child:const Text('Cancel')),
      FilledButton(onPressed:()=>Navigator.pop(ctx,true),child:const Text('Open server')),
    ],
  ));
  if(confirmed != true || !context.mounted) return;
  try {
    await const MethodChannel('bharatbox/native-server').invokeMethod<bool>('overview');
  } catch (_) {
    if(context.mounted) ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content:Text('Server unavailable. Check your Server Edition installation.')));
  }
}
