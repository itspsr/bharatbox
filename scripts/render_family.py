"""Original BharatBox illustrations. Run in Blender 4.3 with Cycles."""
import bpy,math,os
from mathutils import Vector
b=bpy
b.ops.wm.read_factory_settings(use_empty=True)
s=b.context.scene
s.render.engine='CYCLES'
s.cycles.samples=24
s.cycles.use_denoising=False
s.cycles.max_bounces=3
s.render.film_transparent=True
s.view_settings.view_transform='AgX'
s.render.image_settings.file_format='WEBP'
s.render.image_settings.quality=88
s.render.image_settings.color_mode='RGBA'
def material(name,hex,metal=.05,rough=.28):
 m=b.data.materials.new(name);m.use_nodes=True
 n=m.node_tree.nodes['Principled BSDF']
 n.inputs['Base Color'].default_value=tuple((int(hex[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
 n.inputs['Metallic'].default_value=metal;n.inputs['Roughness'].default_value=rough
 return m
dark=material('Graphite','10272D',.45)
sea=material('Pine','046756')
green=material('Jade','13BC91')
mint=material('Mint','7BF5BF')
gold=material('Apricot','FF9738')
cream=material('Porcelain','FAF9E9')
metal=material('Aluminium','91A8AC',.62)
blue=material('Glacier','62BDFF')
def box(x,y,z,w,d,h,m,r=.06,tilt=0):
 b.ops.mesh.primitive_cube_add(location=(x,y,z))
 o=b.context.object;o.dimensions=(w,d,h);b.ops.object.transform_apply(location=False,rotation=False,scale=True)
 o.rotation_euler[1]=tilt
 mod=o.modifiers.new('Soft edges','BEVEL');mod.width=r;mod.segments=6
 o.modifiers.new('Normals','WEIGHTED_NORMAL')
 o.data.materials.append(m)
 return o
def ball(x,y,z,r,m):
 b.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=16,radius=r,location=(x,y,z))
 b.context.object.data.materials.append(m);b.ops.object.shade_smooth()
def wire(points,col,r=.04):
 c=b.data.curves.new('path','CURVE');c.dimensions='3D';c.bevel_depth=r;c.bevel_resolution=5
 sp=c.splines.new('BEZIER');sp.bezier_points.add(len(points)-1)
 for p,co in zip(sp.bezier_points,points):
  p.co=co;p.handle_left_type=p.handle_right_type='AUTO'
 ob=b.data.objects.new('cable',c);s.collection.objects.link(ob);ob.data.materials.append(col)
def icon(k,x=0,y=0,z=0):
 box(x,y,z,1.65,.32,1.6,[cream,mint,gold,sea,blue,dark][k],.15)
 y-=.19
 if k==0:
  ball(x+.36,y,z+.35,.175,gold)
  for dx,a in [(-.22,.8),(.25,.7)]:box(x+dx,y-.04,z-.16,a,.13,a,green if dx<0 else sea,.09,.7854)
 if k==1:
  wire([(x-.32,y,z),(x-.28,y,z+.4),(x,y,z+.55),(x+.28,y,z+.4),(x+.32,y,z)],dark,.083)
  box(x,y-.07,z-.15,.95,.2,.73,sea,.1);ball(x,y-.18,z-.1,.1,cream)
 if k==2:
  ball(x,y,z+.03,.46,cream);box(x,y-.22,z-.2,1.1,.53,.24,cream,.11);ball(x,y,z-.42,.14,dark)
 if k==3:
  for i,h in enumerate([.42,.76,1.12]):box(x+(i-1)*.4,y,z-.55+h/2,.26,.2,h,[mint,cream,gold][i])
 if k==4:
  for d in [-1,1]: box(x+d*.29,y,z,.56,.19,.87,cream,.06,d*-.13)
 if k==5:
  for i in range(3):
   box(x,y,z+.4*(i-1),1.18,.17,.29,metal);ball(x+.38,y-.09,z+.4*(i-1),.058,mint)
def laptop():
 box(0,0,0,5,3.2,.22,metal,.105);box(0,.13,.12,4.54,1.68,.05,dark)
 for j in range(5):
  for i in range(13):box((i-6)*.338,.78-j*.32,.17,.285,.258,.06,sea if i==12 and j==0 else dark,.026)
 box(0,-1.14,.12,1.65,.71,.025,metal)
 box(0,1.45,1.74,5,.22,3.34,dark,.108)
 box(0,1.32,1.74,4.72,.055,3.05,sea,.026)
 for x,z,a in [(-.54,1.7,.56),(.54,1.7,-.56)]:box(x,1.24,z,.99,.12,1.1,mint,.055,a)
 box(0,1.19,2.4,1.1,.13,1.1,cream,.06,.785)
def phone(x,y,z,w=1.23,h=2.46):
 box(x,y,z,w,.25,h,metal,.12);box(x,y-.13,z,w-.08,.11,h-.09,dark,.055)
 box(x,y-.2,z,w-.21,.045,h-.26,green,.022);box(x,y-.23,z+h/2-.22,.35,.03,.08,dark,.014)
def drive():
 box(0,0,0,2.46,1.7,.63,dark,.19);box(0,0,.32,2.28,1.53,.12,sea,.06)
 for j in range(8):box(-.9+.136*j,-.85,0,.055,.018,.25,metal)
 ball(.78,-.85,0,.055,mint)
def hero():
 laptop()
 phone(-2.75,-.94,1.18);phone(-3.7,-.26,.91,.98,1.9)
 box(2.27,-1.8,.21,2.45,1.47,.63,dark,.19);box(2.27,-1.8,.53,2.25,1.33,.11,green)
 for i in range(9):box(1.38+i*.135,-2.54,.21,.055,.02,.225,metal)
 ball(2.97,-2.54,.22,.065,mint)
 wire([(2.5,-.64,0),(3.79,-.34,.1),(4,-1.4,.22),(3.43,-1.79,.22)],dark,.085)
 icon(0,-2.96,.56,3.51);icon(1,2.97,.17,2.74)
 for i in range(7):ball(-2.88+i*.32,-.28,2.88+math.sin(i*.44)*.55,.07,mint if i%2 else gold)
def render(name,scale,p,ratio=1):
 cam.location=Vector(p)+Vector((5,-13,6));cam.rotation_euler=(Vector(p)-cam.location).to_track_quat('-Z','Y').to_euler()
 cam.data.ortho_scale=scale
 s.render.resolution_x=1200 if ratio!=1 else 360;s.render.resolution_y=int(s.render.resolution_x/ratio)
 s.render.filepath=os.path.abspath('docs/site/assets/'+name+'.webp')
 b.ops.render.render(write_still=True)
 for o in list(s.objects):
  if o.type in ['MESH','CURVE']:b.data.objects.remove(o,do_unlink=True)
b.ops.object.camera_add();cam=b.context.object;s.camera=cam;cam.data.type='ORTHO'
s.world=b.data.worlds.new('Studio');s.world.color=(.4,.5,.56)
for pos,power,size in [((-4,-6,9),1250,7),((5,-3,6),680,5),((2,5,7),1700,4)]:
 b.ops.object.light_add(type='AREA',location=pos);o=b.context.object;o.data.energy=power;o.data.shape='DISK';o.data.size=size;o.rotation_euler=(-Vector(pos)).to_track_quat('-Z','Y').to_euler()
hero();render('home',10.5,(0,0,1.73),1.35)
for k,n in enumerate(['photos','vault','reminders','sheets','study','backup']):
 icon(k);render(n,2.72,(0,0,0))
laptop();render('laptop',7,(0,0,1.5))
phone(0,0,0);render('phone',3.25,(0,0,0))
drive();render('drive',3.6,(0,0,0))
box(0,0,0,1.45,2,.61,green,.22);box(0,-1.44,0,1.06,1,.37,metal);render('usb',3.6,(0,-.45,0))
box(0,0,0,2.4,1.8,.17,sea);box(-.25,0,.15,.91,.91,.24,dark)
for i in range(3):box(1,.54*i-.54,.24,.63,.45,.42,metal)
for i in range(13):box(-1+.115*i,.76,.22,.07,.08,.37,gold)
render('board',3.6,(0,0,0))
