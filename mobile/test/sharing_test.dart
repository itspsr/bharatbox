import 'dart:convert';
import 'package:bharatbox/backup.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

void main() {
  test('photo link expires in one day and can be revoked', () async {
    final calls = <String>[];
    final api = BackupApi('https://box.example', MockClient((request) async {
      calls.add('${request.method} ${request.url.path}');
      if (request.method == 'POST') {
        final expiry = DateTime.parse(jsonDecode(request.body)['expiresAt']);
        expect(expiry.isUtc, isTrue);
        expect(expiry.difference(DateTime.now().toUtc()).inSeconds, closeTo(86400, 5));
        return http.Response('{"id":"link1","token":"example"}',201);
      }
      return http.Response('',204);
    }));
    final result = await api.sharePhoto('picture1');
    await api.revokePhoto(result['id']);
    expect(calls, ['POST /api/drive/items/picture1/shares','DELETE /api/drive/shares/link1']);
  });
}
