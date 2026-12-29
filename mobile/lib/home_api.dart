import 'dart:convert';
import 'dart:io';

const homeApps = {
  'ssh':'SSH & SFTP', 'jellyfin':'Jellyfin', 'immich':'Immich',
  'homeassistant':'Home Assistant', 'qbittorrent':'qBittorrent',
  'tailscale':'Tailscale', 'tunnel':'Cloudflare Tunnel',
};

class HomeModule {
  final String id, state;
  final bool installed, enabled;
  final int? port;
  HomeModule(this.id, Map data)
      : installed = data['installed'] == true, enabled = data['enabled'] == true,
        state = data['state'] is String ? data['state'] : 'unknown',
        port = int.tryParse('${data['port']}');
  String get action => !installed ? 'install' : enabled ? 'disable' : 'enable';
}

class HomeApi {
  final int port;
  final String _token;
  final _client = HttpClient()
      ..connectionTimeout = const Duration(seconds: 4)
      ..findProxy = (_) => 'DIRECT';
  HomeApi(this._token, {this.port=8800}) {
    if (!RegExp(r'^hdt_[a-zA-Z0-9_=-]+$').hasMatch(_token)) {
      throw StateError('Use a Homedroid API token starting with hdt_.');
    }
  }
  void close() => _client.close(force:true);

  Future<Map> _request(String path, {bool post=false}) async {
    final url = Uri.http('127.0.0.1:$port','/api/$path');
    final req = await _client.openUrl(post ? 'POST' : 'GET',url);
    req.followRedirects = false;
    req.headers.set('Authorization','Bearer $_token');
    req.headers.set('X-Homedroid-Request','1');
    if (post) {
      req.headers.contentType = ContentType.json;
      req.write('{}');
    }
    final response = await req.close();
    final bytes = <int>[];
    await for (final block in response) {
      if (bytes.length + block.length > 4194304) throw const FormatException();
      bytes.addAll(block);
    }
    if (response.statusCode == 401 || response.statusCode == 403) {
      throw StateError('Check token expiry and scope. Changes require admin access.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw StateError('Homedroid declined the request. Check its dashboard.');
    }
    if (bytes.isEmpty && post) return {};
    final data = jsonDecode(utf8.decode(bytes));
    if (data is! Map || data['ok'] == false || data['error'] != null) {
      throw StateError('Review the job in Homedroid.');
    }
    return data;
  }

  Future<List<HomeModule>> list() async {
    final data = await _request('modules').timeout(const Duration(seconds:8));
    final result = <HomeModule>[];
    for (final item in [...(data['core'] as List), ...(data['apps'] as List)]) {
      if (item is Map && homeApps.containsKey(item['id'])) {
        result.add(HomeModule(item['id'],item));
      }
    }
    if (result.isEmpty) throw StateError('No supported modules found.');
    return result;
  }

  Future<void> change(HomeModule m) async {
    if (!homeApps.containsKey(m.id) || ['tailscale','tunnel'].contains(m.id)) {
      throw StateError('Use the Homedroid dashboard for this service.');
    }
    await _request('modules/${m.id}/${m.action}',post:true).timeout(const Duration(seconds:15));
  }
}
