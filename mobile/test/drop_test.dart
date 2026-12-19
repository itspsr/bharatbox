import 'package:flutter_test/flutter_test.dart';
import 'package:bharatbox/drop.dart';

void main(){
  test('Only local IPv4 addresses with a complete pin can pair',(){
    final sample="bbdrop:v1:192.168.1.10:8754:${'a'*64}:${'b'*48}";
    expect(DropTarget.parse(sample).address.scheme,'https');
    expect(()=>DropTarget.parse(sample.replaceFirst('192.168.1.10','example.org')),throwsFormatException);
    expect(()=>DropTarget.parse(sample.substring(1)),throwsFormatException);
    expect(()=>DropTarget.parse(sample.replaceFirst('a'*64,'a'*63)),throwsFormatException);
  });
}
