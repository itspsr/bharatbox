import 'package:material_ui/material_ui.dart';

/// The same three layers as the website mark, drawn at device resolution.
class BrandScene extends StatelessWidget {
  final bool compact;
  const BrandScene({super.key,this.compact=false});

  @override
  Widget build(BuildContext context) {
    final still=MediaQuery.disableAnimationsOf(context);
    final size=compact ? 86.0 : 164.0;
    return DecoratedBox(
      decoration:BoxDecoration(
        borderRadius:BorderRadius.circular(compact ? 26 : 0),
        gradient:const RadialGradient(center:Alignment(-.25,-.25),radius:1.05,
          colors:[Color(0xff1d5847),Color(0xff10382e),Color(0xff092920)])),
      child:TweenAnimationBuilder<double>(
        duration:Duration(milliseconds:compact ? 1300 : 1850),
        tween:Tween(begin:still ? 1.0 : 0.0,end:1.0),
        builder:(context,t,child) {
          final reveal=const Interval(.18,.72,curve:Curves.easeOutCubic).transform(t);
          final mark=CustomPaint(size:Size.square(size),painter:_Layers(t));
          final word=Opacity(opacity:reveal,child:Transform.translate(
            offset:Offset(0,12*(1-reveal)),child:Column(mainAxisSize:MainAxisSize.min,
              crossAxisAlignment:compact ? CrossAxisAlignment.start : CrossAxisAlignment.center,
              children:[
                Text('BharatBox',style:TextStyle(color:Colors.white,fontSize:compact ? 25 : 38,
                  fontWeight:FontWeight.w800,letterSpacing:-1.2)),
                const Text('Your cloud. Your server.',style:TextStyle(color:Color(0xffbdebcf),fontSize:14)),
              ])));
          if (compact) {
            return Padding(padding:const EdgeInsets.symmetric(horizontal:14,vertical:14),
              child:Row(mainAxisAlignment:MainAxisAlignment.center,children:[
                mark,const SizedBox(width:14),Flexible(child:FittedBox(fit:BoxFit.scaleDown,child:word)),
              ]));
          }
          return Center(child:FittedBox(fit:BoxFit.scaleDown,child:Column(mainAxisSize:MainAxisSize.min,
            children:[mark,const SizedBox(height:16),word])));
        }));
  }
}

class _Layers extends CustomPainter {
  final double time;
  _Layers(this.time);

  @override
  void paint(Canvas canvas,Size size) {
    canvas.scale(size.width/160);
    for (var i=0;i<3;i++) {
      final arrival=Interval(i*.13,.61+i*.13,curve:Curves.easeOutCubic).transform(time);
      final settle=const Interval(.65,1,curve:Curves.easeInOut).transform(time);
      final y=111-i*(35-5*settle)-38*(1-arrival);
      final path=Path()..moveTo(80,y-33)..lineTo(146,y)..lineTo(80,y+33)..lineTo(14,y)..close();
      final paint=Paint()..strokeJoin=StrokeJoin.round..strokeWidth=4;
      if (i<2) {
        paint.style=PaintingStyle.stroke;
        paint.color=(i==0 ? const Color(0xffffb369) : const Color(0xff51ddbe)).withValues(alpha:arrival);
      } else {
        paint.shader=LinearGradient(begin:Alignment.topLeft,end:Alignment.bottomRight,colors:[
          const Color(0xffedffe2).withValues(alpha:arrival),
          const Color(0xff88f2ca).withValues(alpha:arrival),
        ]).createShader(path.getBounds());
      }
      canvas.drawPath(path,paint);
      if (i==2) {
        canvas.drawLine(Offset(48,y-16),Offset(112,y+16),
          Paint()..color=const Color(0xff246957).withValues(alpha:arrival)..strokeWidth=5);
      }
    }
  }

  @override
  bool shouldRepaint(_Layers oldDelegate)=>oldDelegate.time!=time;
}
