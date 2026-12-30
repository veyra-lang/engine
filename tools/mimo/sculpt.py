"""Mimo, an original baker character. Run with Blender 4.5 as a Python module.

The sculpt is created in engine coordinates. The editable .blend uses Blender's
Z-up coordinates. The game archive uses Y up and the snout points along +Z.
"""
from pathlib import Path
import math
from math import sin, cos, pi, sqrt, exp
import os, json, zlib, struct, random
import bpy
import bmesh
import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator
from skimage.measure import marching_cubes

base=Path(__file__).parent
random.seed(11421)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
TAU=2*pi
parts={}
bones={}
offsets=dict(torso=(0,0,0),head=(0,.354,.039),hat=(.061,.188,-.029),
             eyeL=(-.101,.012,.19),eyeR=(.101,.012,.19),
             smile=(0,-.045,.244),earL=(-.245,.099,-.078),earR=(.245,.099,-.078))
def axis(p): return (p[0],-p[2],p[1])
for k,p in offsets.items():
    obj=bpy.data.objects.new(k,None)
    scene.collection.objects.link(obj)
    if k!='torso': obj.parent=bones['torso' if k=='head' else 'head']
    obj.location=axis(p)
    obj.empty_display_size=.03
    bones[k]=obj

def sat(x):return max(0.,min(float(x),1.))
def smooth(a,b,x):
    v=sat((x-a)/(b-a))
    return v*v*(3-2*v)
def base_rgb(c):
    return np.array([int(c[i:i+2],16)/255 for i in [0,2,4]]) if type(c)==str else np.asarray(c)
cache={}
def rgb(c):
    if type(c)!=str:return c
    if c not in cache:cache[c]=base_rgb(c)
    return cache[c]
def mix(a,b,x):
    f=sat(x)
    return rgb(a)*(1-f)+rgb(b)*f
def spindle(c,s=1.):
    return (min(1,rgb(c)[0]*s),min(1,rgb(c)[1]*s),min(1,rgb(c)[2]*s))
def unit(v):
    n=np.linalg.norm(v)
    return v/n if n>1e-8 else np.array([1.,0.,0.])
def matrix(rx=0,ry=0,rz=0):
    a,b,c=cos(rx),cos(ry),cos(rz)
    x,y,z=sin(rx),sin(ry),sin(rz)
    return np.array([[c,-z,0],[z,c,0],[0,0,1]])@np.array([[b,0,y],[0,1,0],[-y,0,b]])@np.array([[1,0,0],[0,a,-x],[0,x,a]])
def signed(t,e):return math.copysign(abs(t)**e,t)
def store(part,material,verts,faces,colours,title):
    key=(part,material)
    data=parts.setdefault(key,[])
    data.append((np.asarray(verts),faces,np.asarray(colours),title))
def sheet(part,material,title,nu,nv,fn,wrap=True,flip=False):
    vs=[];cs=[];fs=[]
    w=nu if wrap else nu+1
    for j in range(nv+1):
        for i in range(w):
            p,c=fn(i/nu,j/nv)
            vs.append(p);cs.append(rgb(c))
    for j in range(nv):
        for i in range(nu):
            a=j*w+i
            b=j*w+(i+1)%w
            q=(a,b,b+w,a+w)
            fs.append(q[::-1] if flip else q)
    store(part,material,vs,fs,cs,title)
def form(part,material,name,p,scale,col,rot=(0,0,0),sub=(16,10),e=1.,warp=None):
    M=matrix(*rot)
    def surface(u,v):
        t=u*TAU;b=(v-.5)*pi
        a=signed(sin(t),e)*signed(cos(b),e)
        y=signed(sin(b),e)
        z=signed(cos(t),e)*signed(cos(b),e)
        d=(a,y,z) if warp is None else warp(a,y,z)
        colour=col(a,y,z) if callable(col) else col
        return M@(np.array(d)*scale)+p,colour
    sheet(part,material,name,*sub,surface)
def path_curve(part,material,name,path,width,col,depth=None,res=14,sides=7,anchor=(0,0,1)):
    p=np.asarray(path)
    f=CubicSpline(np.linspace(0,1,len(p)),p)
    def r(a):
        if callable(a):return a
        if type(a) in (float,int):return lambda v:a
        return PchipInterpolator(np.linspace(0,1,len(a)),a)
    w=r(width);d=r(depth) if depth is not None else w
    prev=np.array(anchor,dtype=float)
    samples=[]
    for i in range(res+1):
        v=i/res
        z=f(v)
        up=unit(f(v,1))
        if abs(prev@up)>.993:prev=np.array([0.,1.,0.]) if abs(up[1])<.7 else np.array([1.,0.,0.])
        side=unit(np.cross(up,prev));prev=unit(np.cross(side,up))
        samples.append((z,side*w(v),prev*d(v)))
    def fn(u,v):
        point,b,c=samples[round(v*res)]
        t=TAU*u
        return point+b*sin(t)+c*cos(t),col(u,v) if callable(col) else col
    sheet(part,material,name,sides,res,fn)
def trim(part,mat,name,points,r,c,**kw):
    path_curve(part,mat,name,points,[.0007,r,r,.0007],c,**kw)
def lathe(part,mat,name,profile,col,offset=(0,0,0),rot=(0,0,0),seg=36,n=None,shape=None):
    # Profiles supply a radius on each horizontal axis and optional center offsets.
    profile=np.array([list(row)+[0.]*(5-len(row)) for row in profile])
    spline=CubicSpline(np.linspace(0,1,len(profile)),profile)
    M=matrix(*rot)
    def surface(u,v):
        y,w,d,ox,oz=spline(v)
        a=TAU*u
        p=[ox+sin(a)*w,y,oz+cos(a)*d]
        if shape:p=shape(a,v,p)
        return M@p+offset,col(a,v,p) if callable(col) else col
    sheet(part,mat,name,seg,n or len(profile)*2,surface)

def sdf(name,bone,bounds,step,fun,cfn,ratio,kind='fur'):
    # Generate an isosurface and use Blender for remeshing, smoothing and collapse.
    xs,ys,zs=[np.arange(a,b,step,dtype='f') for a,b in bounds]
    x,y,z=xs[:,None,None],ys[None,:,None],zs[None,None,:]
    field=fun(x,y,z)
    verts,faces,_,_=marching_cubes(field,level=0,spacing=(step,)*3,gradient_direction='ascent',allow_degenerate=False)
    verts+=np.array([xs[0],ys[0],zs[0]])
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts.tolist(),[],faces.tolist())
    obj=bpy.data.objects.new(name,mesh);scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active=obj
    obj.select_set(True)
    smooth_mod=obj.modifiers.new('Even surface','SMOOTH')
    smooth_mod.iterations=4;smooth_mod.factor=.575
    bpy.ops.object.modifier_apply(modifier=smooth_mod.name)
    dec=obj.modifiers.new('Game topology','DECIMATE');dec.ratio=ratio
    bpy.ops.object.modifier_apply(modifier=dec.name)
    mesh=obj.data
    xyz=np.array([tuple(v.co) for v in mesh.vertices])
    surf=[tuple(f.vertices) for f in mesh.polygons]
    bpy.data.objects.remove(obj,do_unlink=True)
    bpy.data.meshes.remove(mesh)
    store(bone,kind,xyz,surf,[rgb(cfn(*v)) for v in xyz],name)
def join(a,b,r):
    h=np.maximum(0,r-np.abs(a-b))/r
    return np.minimum(a,b)-.25*r*h*h
def ell(x,y,z,a,b,c):
    return (np.sqrt((x/a)**2+(y/b)**2+(z/c)**2)-1)*np.minimum(np.minimum(a,b),c)


def skull(x,y,z):
    # A domed crown, two low cheek pads and a very short bilobed muzzle.
    a=np.abs(x)
    w=.223-.026*np.tanh(14*y)
    dome=ell(x,y-.004,z+.024,w,.205,.211)
    side=ell(a-.142,y+.059,z-.02,.123,.114,.159)
    lip=ell(a-.021,y+.029,z-.177,.05,.039,.061)
    lower=ell(x,y+.065,z-.074,.182,.113,.139)
    return join(join(join(dome,side,.057),lower,.049),lip,.016)
def front(x,y):
    lo=.015;hi=.319
    for _ in range(19):
        z=.5*(lo+hi)
        if skull(x,y,z)<0:lo=z
        else:hi=z
    return lo

def head_ink(x,y,z):
    a=abs(x)
    c=mix('b56736','eba052',smooth(-.23,.14,z+.13*y))
    c=mix(c,'f8c575',.48*smooth(-.11,.16,y)*smooth(-.04,.186,z))
    # Two softly furred lobes give the forehead blaze its heart silhouette.
    border=-.012-.076*a+.011*cos(24*x)+.005*sin(143*a+y*66)
    blaze=.068+.055*exp(-((a-.047)/.034)**2)
    top=smooth(.109,.062,a)*smooth(blaze+.016,blaze-.018,y)
    cream=max(top,smooth(.024,-.017,y-border)*smooth(-.109,.112,z))
    c=mix(c,mix('e4a866','fff0cd',smooth(-.214,-.089,y)),cream*smooth(-.049,.101,z+.055))
    c=mix(c,'ff865c',.97*exp(-(((a-.157)/.066)**2+((y+.038)/.031)**2)**1.56)*smooth(.018,.13,z))
    socket=exp(-((a-.097)/.044)**2-((y-.011)/.042)**2)*smooth(.08,.14,z)
    c=mix(c,'854328',.44*socket)
    c=mix(c,'d38355',.3*exp(-(x/.029)**2-((y+.028)/.027)**2)*smooth(.185,.23,z))
    c=mix(c,'9e5533',.49*smooth(.14,.211,y)*smooth(.133,.02,z))
    return c*(.988+.016*sin(133*x+61*y+11*sin(28*y))*cos(y*158+49*z))
sdf('Heart blaze and soft cheeks','head',[(-.302,.302),(-.222,.242),(-.261,.284)],.0052,skull,head_ink,.223)
for side,suffix in [(-1,'L'),(1,'R')]:
    ear='ear'+suffix
    ear_curve=CubicSpline(np.linspace(0,1,13),[
        [.001,.006],[.35,.007],[.62,.02],[.813,.049],[.906,.071],[.967,.074],
        [1,.063],[1,.041],[.941,.013],[.81,-.014],[.561,-.032],[.32,-.041],[.001,-.043]])
    def ear_surface(u,v):
        t=TAU*u;r,dep=ear_curve(v)
        x=sin(t)*r;y=cos(t)*r
        p=[.008*side+.143*x*(1+.022*y)-.003*y*y*side,.004+.157*y+.011*x*side,.017+dep+.007*sin(2*t+.45)*r]
        p[2]-=.016*x*side
        if v<.389:
            c=mix('e98570','ffc6ad',.61+v*.49+.22*x*side-.25*y)
            c=mix(c,'fca68d',.32*smooth(.22,.38,v))
        else:
            c=mix('f7b76c','b45632',smooth(.46,.96,v)*.77)
            c=mix(c,'ffd48b',.65*smooth(.17,.8,y))
        c=mix(c,'b75937',.39*smooth(.06,-.88,y-.41*x*side))
        return matrix(-.105,side*.08,-.13*side)@p,c
    sheet(ear,'fur','Pink ears',44,25,ear_surface)
    # Chestnut eyes on the front plane of the face. The socket and rim
    # stay shallow, so neither eye detaches as the head turns.
    bone='eye'+suffix
    eyeX=side*.097;eyeY=.011
    eyeZ=front(eyeX,eyeY)
    offsets[bone]=(eyeX,eyeY,eyeZ+.001)
    bones[bone].location=axis(offsets[bone])
    turn=side*.396
    def gaze(u,v):
        a=u*TAU
        x=.0265*sin(a)*v
        y=.028*cos(a)*v
        z=.016*(1.-v*v)-.004
        p=matrix(-.103,turn)@[x,y,z]
        q=.75*smooth(-.01,-.024,y)*smooth(1.,.71,v)
        c=mix('1c120f','70452b',q)
        c=mix(c,'584846',smooth(.014,.032,y)*.39)
        return p,c
    sheet(bone,'glaze','Glazed cocoa eye',23,9,gaze)
    for j,(a,b,r) in enumerate([(-.008,.009,.0041),(-.003,.014,.00135)]):
        pos=matrix(-.103,turn)@[a,b,.0129-.016*((a/.0265)**2+(b/.028)**2)]
        form(bone,'shine','Window reflection',pos,(r,r*.86,.0015),'fff9ee' if j==0 else 'ffe5cb',(.08,turn),sub=(9,5))
    # Feathered white whiskers sit above a single cinnamon strand.
    for j in range(3):
        q=j-1
        a=.047+.01*j
        y=-.029-.005*q;z=front(a,y)
        path=[(a*side,y,z-.002),(.13*side,y+.007-.009*q,.241),
              (.204*side,y+.008-.019*q,.212),((.295-.019*q)*side,y-.029-.038*q,.169)]
        path_curve('head','silk','Whisker',path,[.0015,.00134,.00112,.00049],
                   'aa6244' if j==1 else 'fff7d7',depth=[.0017,.0015,.0011,.0004],res=11,sides=5,anchor=(0,1,0))
noseZ=front(0,-.01)
form('head','glaze','Strawberry nose',(0,-.01,noseZ+.004),(.0212,.0131,.014),
     lambda x,y,z:mix('d95c50','ffae9b',.56+.42*y+.07*z),rot=(.08,0,0),sub=(17,9),e=.86,
     warp=lambda x,y,z:(x*(1+.32*y),y,z))
form('head','shine','Soft highlight',(-.005,-.004,noseZ+.0179),(.005,.0015,.0014),'ffd4bf',(.23,-.1,.035),sub=(9,5))
trim('head','fur','Muzzle seam',[(0,y,front(0,y)+.0005) for y in [-.016,-.024,-.03,-.034]],.0018,'bd7050',res=8,sides=6)
for sign in [-1,1]:
    def place(s,t):
        x=s*sign
        return (x,t+.045,front(x,t)-.2435)
    trim('smile','fur','Little smile',[place(s,t) for s,t in [(0,-.032),(.005,-.039),(.01,-.042),(.016,-.043),(.022,-.041),(.026,-.036)]],
          .00155,'c6825f',depth=.00197,res=14,sides=6)
# Sparse tapered tufts at the top of the forehead.
for j,(x,w,h) in enumerate([(-.089,.018,.016),(-.062,.018,.035),(-.041,.018,.027),(-.022,.022,.019)]):
    path_curve('head','fur','Soft crest',[(x,.144,.054),(x-.002,.172,.037),(x-.022,.177+h*.36,.03),
        (x-.035,.171+h,.029)],[w*.67,w*.91,w*.46,.00036],lambda u,v:mix('dc8745','ffce7f',v*.87+.083*sin(TAU*u)),res=11,sides=9)


hat='hat'
def pleats(a,v,p):
    x,y,z=p
    d=1+.044*sin(9*a+.67*(.51-v))-.064*exp(-((cos(a*9.+v*.59-1.14)+1)/.29)**2)+.01*sin(18*a)
    d+=.023*cos(3*a)*v
    return [x*d+.011*v**3,y+.012*cos(4*a-.2)*sin(v*pi),z*d-.01*v]
lathe(hat,'linen','Brioche crown',[
    (.028,.106,.114),(.05,.134,.125),(.063,.161,.149),(.09,.18,.166),
    (.133,.169,.159),(.175,.136,.123),(.187,.062,.063),(.19,.001,.001)],
    lambda a,v,p:mix('d5b79c','fffff8',smooth(.016,.109,p[1])+.18*cos(8*a-.28)+.023*sin(a*23.)),
    seg=64,n=18,shape=pleats)
lathe(hat,'linen','Toque base',[
    (-.041,.115,.118),(-.029,.124,.125),(.004,.126,.126),(.048,.126,.126),(.068,.108,.107)],
    lambda a,v,p:mix('d8bc99','fff6e2',.54+.044*sin(26*a)+.46*(v-.5)+.07*cos(4*a)),seg=44,n=10)
lathe(hat,'linen','Toque band',[
    (-.022,.123,.123),(-.017,.13,.13),(.006,.131,.131),(.012,.129,.129),(.015,.126,.126)],
    lambda a,v,p:mix('22494d','72938a',.51+.036*sin(26*a)+.29*(v-.5)+.1*cos(4*a)),seg=46,n=7)
for t in range(36):
    theta=t*TAU/36
    trim(hat,'linen','Band stitch',[(.1315*sin(a),.004,.1315*cos(a)) for a in [theta-.066,theta,theta+.066]],.00096,'efd19b',sides=5,res=4)
# Crescent brooch and two loose ribbon tails.
def crescent(a,v):
    t=a*TAU
    phi=.45+v*(TAU-1.71)
    w=.0099*(sin(pi*v)**.83)+.00031
    return [.081+(.023+w*cos(t))*cos(phi),.003+(.023+w*cos(t))*sin(phi),
            .147+.0091*sin(t)*sin(pi*v)-.013*cos(phi)],mix('e68a17','fff58f',.57+.4*sin(t))
sheet(hat,'brass','Crescent pin',10,24,crescent,flip=True)
for k in range(2):
    def ribbon(u,v):
        x=.078+(.032+.041*k)*v+.015*(2*u-1)+.004*sin(3*v)
        y=-.012-(.118-.019*k)*v+.006*sin(4*v)+.012*abs(u-.5)*v
        z=.143+.017*sin(v*3.1)+.003*cos(u*6)-.01*k
        return [x,y,z],mix('a52d23','ee6547',.51+.22*cos(6*u)+.18*v)
    sheet(hat,'silk','Cherry ribbon',5,9,ribbon,wrap=False,flip=True)
# The stomach widens below the apron, ending just above the toes.
profile=np.array([[-.194,.01,.014],[-.183,.128,.116],[-.149,.194,.155],[-.086,.226,.183],
         [-.024,.23,.192],[.051,.207,.174],[.114,.178,.147],[.176,.139,.129],
         [.215,.118,.098],[.226,.012,.01]])
contour=PchipInterpolator(profile[:,0],profile[:,1:])
def tummy(a,y,r=0):
    w,d=contour(y)
    return [(w+r)*sin(a),y,(d+r)*cos(a)-.019+.019*y]
def fur_coat(u,v):
    y=-.194+.42*v
    a=TAU*u
    c=mix('b25c30','f6b565',smooth(-.2,.051,y)+.036*sin(3*a))
    c=mix(c,'fff2d6',smooth(.78,.97,cos(a))*.88)
    c=mix(c,'b8653a',.47*smooth(.104,.16,y))
    return tummy(a,y),c
sheet('torso','fur','Honey belly',54,23,fur_coat)
# The twill apron is fitted to the same spline, down to its low hem.
def apron_panel(u,v,r=.014,wide=0.,drop=0.):
    a=(2*u-1)*(.792-.021*v+wide)
    p=tummy(a,.073-(1-v)*(.153+.018*cos(a*3.1))-drop,r+.006*cos(6*a)*max(.0,1-v))
    return p
def apron(u,v):
    a=2*u-1
    w=.69+.057*sin(17*a-5*v)+.044*sin(33*a)+.13*sin(3*v)-.12*cos(5.*v)
    colour=mix('204e54','83a59a',w)
    return apron_panel(u,v),colour
sheet('torso','linen','Cotton apron',32,11,apron,wrap=False)
for y,width,c in [(.14,.125,'f7d598'),(.222,.019,'ffe1a0'),(.066,.012,'fff1c9')]:
    sheet('torso','linen','Apron hem',30,2,lambda u,v:(apron_panel(u,y+(v-.5)*width,.017),c),wrap=False)
# The scallops consist of cloth, with darker pierced embroidery at the edge.
def lace(u,v):
    t=.5+.5*cos(u*TAU*13)
    point=apron_panel(u,.055*v,.011,.061,(.019+.01*t)*(1-v))
    return point,mix('f8d3ad','ffefd1',.48+.38*v)
sheet('torso','linen','Scalloped lace',104,4,lace,wrap=False)
for s in [-1,1]:
    def braid(u,v):
        t=.5+.5*cos(v*TAU*6)
        xx=.5+s*(.493+.067*(1-u)*(.68+.32*t))
        return apron_panel(xx,v,.011),mix('ffdab9','fff8da',u)
    sheet('torso','linen','Lace edge',2,43,braid,wrap=False)
    def hem(u,v):
        return apron_panel(.5+s*(.463+.012*(u-.5)),v,.0178),'efd591'
    sheet('torso','linen','Edge stripe',2,9,hem,wrap=False)
for j in range(14):
    u=j/13
    p=apron_panel(u,.0,.013,.061,.012)
    form('torso','linen','Stitch',p,(.00165,.0025,.00175),'ba5b35',sub=(6,4))
for j in range(26):
    u=(j+.5)/26
    trim('torso','linen','Thread',[apron_panel(u+k,.029,.016) for k in [-.013,0,.013]],.00082,'d3aa76',sides=5,res=4)
def sash(u,v):
    a=u*TAU
    p=tummy(a,.062+v*.025+.007*cos(a*2),.008+.007*sin(pi*v))
    return p,mix('234d50','80a294',.41+.36*sin(pi*v)+.053*sin(32*a))
sheet('torso','linen','Waist tape',56,5,sash)
for j in range(44):
    a=(j+.5)*TAU/44
    trim('torso','linen','Thread',[tummy(a+d,.073+.007*cos(2*a),.0155) for d in [-.053,0,.053]],.00071,'d4b989',sides=5,res=4)
def cloth_tail(part,title,points,span,tint,back=False):
    f=CubicSpline(np.linspace(0,1,len(points)),np.array(points))
    wf=PchipInterpolator(np.linspace(0,1,len(span)),span)
    def fn(u,v):
        q=f(v);tangent=unit(f(v,1))
        side=unit(np.cross(tangent,[0,0,-1 if back else 1]))
        normal=unit(np.cross(side,tangent))
        p=q+side*(2*u-1)*wf(v)+normal*(.003*sin(5*u+.46*v)+.004*sin(5*v))
        return p,tint(u,v)
    sheet(part,'silk',title,8,14,fn,wrap=False,flip=False)
bowX=-.023
for s in [-1,1]:
    pts=[(bowX,.07,-.218),(bowX+.044*s,.096,-.225),(bowX+.088*s,.104,-.209),
         (bowX+.095*s,.078,-.196),(bowX+.06*s,.067,-.213),(bowX+.01*s,.072,-.219)]
    path_curve('torso','linen','Twill bow',pts,[.009,.023,.032,.029,.02,.006],
               lambda a,v:mix('2b5457','87aa9b',.59+.24*cos(a*TAU)+.11*sin(v*6)),depth=.012,res=18,sides=8)
    cloth_tail('torso','Waist tie',[(bowX,.078,-.218),(bowX+.025*s,.045,-.225),
        (bowX+.061*s,-.013,-.225),(bowX+.091*s,-.07+.013*s,-.21)],
        [.013,.024,.024,.026],lambda u,v:mix('24464d','749989',.54+.32*sin(u*6)+.14*v),True)
form('torso','linen','Waist knot',(bowX,.072,-.235),(.027,.024,.021),'59867b',sub=(11,6),e=.8)
# Folded scarf with fabric grain under the muzzle.
def kerchief(a,v,p):
    x,y,z=p
    return [x,.005*cos(2*a+.41)+y-.016*cos(a),z+.002*sin(v*pi)]
lathe('torso','silk','Red neckerchief',[
    (.134,.164,.152),(.155,.178,.166),(.168,.175,.164),(.181,.166,.161),(.191,.153,.149)],
    lambda a,v,p:mix('8c2220','ec4d32',.53+.25*sin(11*v+.73*sin(a))+.123*cos(a*4.3)),n=13,shape=kerchief)
form('torso','silk','Scarf knot',(.026,.148,.166),(.029,.031,.034),
     lambda x,y,z:mix('922622','e3412e',.57+.24*sin(x*2.7+y)),(0,.35,-.52),sub=(16,9),e=.84)
for j in range(2):
    dx=1 if j else -1
    pts=[(.026,.142,.177),(.026+dx*.025,.122,.181),
         (.026+dx*.052,.084,.193),(.022+.062*dx,.015+j*.028,.211-j*.007)]
    cloth_tail('torso','Knotted scarf',pts,[.011,.029,.022,.0004],lambda u,v:mix('aa211d','f55336',.56+.21*sin(7*u+v)+.17*v))

# Alternate costumes share the same face and joints. Only the hat and
# the waist layer change their topology. Body pigment is chosen at runtime.
for k in range(4):
    name='look'+str(k)
    offsets[name]=(0,0,0)
    extra=bpy.data.objects.new(name,None)
    scene.collection.objects.link(extra);extra.parent=bones['torso']
    extra.empty_display_size=.02;bones[name]=extra
    if k:
        name='hat'+str(k)
        offsets[name]=[(0,0,0),(-.057,.196,-.024),(-.019,.194,-.034),(.04,.186,-.017)][k]
        extra=bpy.data.objects.new(name,None)
        scene.collection.objects.link(extra);extra.parent=bones['head']
        extra.location=axis(offsets[name]);extra.empty_display_size=.02
        extra.rotation_euler=(.06,[0.,-.23,-.16,.172][k],0.)
        bones[name]=extra
for key in list(parts):
    if key[0]=='torso' and key[1]!='fur':
        parts[('look0',key[1])]=parts.pop(key)

def button(part,at,r,dy=0):
    a=matrix(0,dy)
    form(part,'brass','Stud',at,(r,r,r*.44),'cd7022',(0,dy),sub=(12,7),e=.76)
    form(part,'brass','Polished centre',at+a@[0,0,r*.27],(.79*r,.79*r,.4*r),'ffc958',(0,dy),sub=(13,7))

def moon(part,at,s,rotation=0):
    def curve(a,v):
        t=a*TAU
        phi=.75+v*(TAU-1.42)
        w=.42*(sin(pi*v)**.83)+.013
        p=np.array([(1+w*cos(t))*cos(phi),(1+w*cos(t))*sin(phi),.36*sin(t)*sin(pi*v)])
        return np.array(at)+matrix(0,0,rotation)@p*s,mix('cc7015','ffe88c',.6+.43*sin(t))
    sheet(part,'brass','Golden crescent',8,20,curve,flip=True)
def streamers(part,at,side,colors):
    for k,color in enumerate(colors):
        def ribbon(u,v):
            x=(.016+k*.029)*v*side+.011*(2*u-1)+.003*sin(4*v)
            y=-(.087-.014*k)*v+.007*abs(u-.5)*v
            z=.007*sin(pi*v)+.002*cos(u*6)-.009*k
            return np.array(at)+[x,y,z],spindle(color,.83+.14*cos(u*TAU)+.11*v)
        sheet(part,'silk','Short hat ribbon',5,9,ribbon,wrap=False,flip=True)
# Biscuit wears a floppy moss cap with a stitched bill.
lathe('hat1','linen','Moss baker cap',[
      (-.047,.118,.112),(-.028,.138,.131),(-.016,.183,.16),(.025,.205,.18),
      (.075,.203,.174),(.106,.182,.145),(.143,.118,.094),(.154,.002,.003)],
      lambda a,v,p:mix('455544','a7ae7b',.37+.117*sin(6*a)+.46*v),seg=42,n=16,
      shape=lambda a,v,p:(p[0]-.078*v**2,p[1]+.014*cos(a+2)*sin(v*pi),p[2]-.064*v))
lathe('hat1','linen','Cap brim',[(-.045,.131,.126),(-.018,.143,.134),(.005,.146,.14)],'505f48',seg=39,n=6)
def bill(u,v):
    a=(u-.5)*3.11
    return (.137*sin(a)*(1+.036*v),-.029+.015*sin(a)**2-.032*v*(1-.83*sin(a)**2),.138*cos(a)+v*.081*cos(a)**2),mix('675532','c3b787',v)
sheet('hat1','linen','Visor',29,5,bill,False)
trim('hat1','linen','Visor trim',[bill(i/14,1)[0] for i in range(15)],.0037,'bdb379',res=26,sides=5)
for j in range(6):
    t=(.5+j)*TAU/6
    trim('hat1','linen','Tailored seam',[(.142*sin(t),-.011,.134*cos(t)),(.198*sin(t)-.023,.051,.17*cos(t)-.033),
        (.128*sin(t)-.055,.128,.108*cos(t)-.049),(-.078,.153,-.064)],.0019,'495437',res=15,sides=5)
moon('hat1',[-.118,.015,.136],.022,.78)
streamers('hat1',[-.12,.01,.129],-1,['d34132','ecbc54','cf4832'])
# Truffle has a soft flour-dusted beret with a folded underbrim.
lathe('hat2','linen','Dusted beret',[
     (-.026,.111,.111),(-.013,.146,.14),(-.009,.187,.18),(.025,.202,.191),
     (.069,.187,.179),(.108,.13,.122),(.127,.002,.002)],lambda a,v,p:mix('cb8350','ffe4bb',v+.08*sin(4*a)),
     seg=44,n=16,shape=lambda a,v,p:(p[0]-.041*v,p[1]+.012*sin(a*7)*sin(pi*v),p[2]-.017*v))
lathe('hat2','linen','Folded band',[(-.062,.121,.121),(-.044,.151,.142),(-.007,.143,.141),(.007,.155,.14)],
      lambda a,v,p:mix('17434e','5d8a85',v),seg=37,n=7)
trim('hat2','linen','Brim fold',[[-.154,-.035,.04],[-.103,-.041,.124],[0,-.055,.165],[.086,-.043,.133],[.145,-.028,.058]],.011,'f4cd94',res=23)
moon('hat2',[-.092,-.031,.151],.024,.62)
streamers('hat2',[-.096,-.038,.143],-1,['cd3921','ffbc3d'])
# Honey has a fluted flour hat with a scalloped border and a striped scarf.
lathe('hat3','linen','Flour hat',[
      (-.033,.136,.127),(.012,.139,.136),(.044,.171,.16),(.095,.185,.178),
      (.147,.152,.144),(.164,.065,.069),(.168,.002,.002)],lambda a,v,p:mix('d3b392','fff6dd',.29+v),seg=57,n=14,shape=pleats)
lathe('hat3','linen','Sea green ribbon',[(-.043,.129,.125),(-.024,.148,.144),(.004,.15,.142),(.022,.148,.144)],'4e8074',seg=44,n=7)
for j in range(23):
    q=j*TAU/23
    form('hat3','linen','Scalloped border',(.149*sin(q),.016,.145*cos(q)),(.024,.017,.007),'ffedcc',(0,q),sub=(9,5))
    form('hat3','silk','Lace knot',(.156*sin(q),.016,.153*cos(q)),(.0034,.0032,.0041),'d1643a',(0,q),sub=(6,4))
moon('hat3',[.093,-.012,.133],.023,.3)
streamers('hat3',[.102,-.019,.13],1,['cd4433','ffbc43'])
for k in [1,2]:
    name='look'+str(k)
    def shirt(u,v):
        a=u*TAU
        return tummy(a,.021+v*.176,.008+.005*sin(15*a)*sin(2*pi*v)),mix('cba476','fff1cd',v+.195)
    sheet(name,'linen','Cotton shirt',40,8,shirt)
    for s in [-1,1]:
        path=[(.092*s,.046,.169),(.097*s,.113,.132),(.114*s,.181,.074),
            (.11*s,.189,-.084),(.079*s,.115,-.158),(.08*s,.036,-.205)]
        path_curve(name,'linen','Overall strap',path,[.023,.018,.024,.021],lambda u,v:mix('15323f','52767b',.53+.31*cos(6*u)),depth=.01,res=19)
        trim(name,'linen','Frontstitch',[(x+s*.013,y,z+.008) for x,y,z in path[:3]],.0019,'edbb6b',res=8,sides=4)
    if k==1:
        def jeans(u,v):
            a=u*TAU
            y=-.176+v*(.21+.068*max(.0,cos(a))**4)
            return tummy(a,y,.012),mix('183047','38606b',.28+.5*v+.059*sin(a*17))
        sheet(name,'linen','Denim dungarees',42,17,jeans)
        def denim(u,v):
            return tummy(1.02*(u-.5),-.052+.113*v+.044*(u-.5)**2,.022),mix('183c4f','486a74',.4+.3*v)
        sheet(name,'linen','Baker pocket',17,6,denim,False)
        for t in range(13):
            trim(name,'linen','Copper thread',[denim((t+h)/13,.88)[0] for h in [0,.38,.76]],.0017,'fdcc71',res=4,sides=4)
        sheet(name,'linen','Square patch',10,5,lambda u,v:(tummy(-1.25+.46*u,-.105+.074*v,.02),'b69964'),False)
        for s in [-1,1]:
            button(name,[.094*s,.065,.168],.019,.4*s)
    else:
        def apron2(u,v):
            p=apron_panel(u,.18+.73*v,.022,.21)
            c=mix('124455','4e857f',.68+.21*cos(u*17))
            return p,c
        sheet(name,'linen','Bartender apron',26,9,apron2,False)
        for j in range(19):
            trim(name,'linen','Dashed stitch',[apron2((j+h)/19,.134)[0] for h in [0,.39,.79]],.0026,'ffd48b',res=4,sides=4)
        for s in [-1,1]:
            button(name,[.113*s,.031,.17],.026,.41*s)
        lathe(name,'silk','Polka scarf',[(.132,.165,.155),(.146,.182,.161),(.164,.177,.169),(.193,.15,.146)],'b32828',n=9,shape=kerchief)
        for j in range(25):
            a=(j-12)*.249
            form(name,'linen','Butter fleck',(.181*sin(a),.156-.015*cos(a)+.008*sin(j*4.),.171*cos(a)+.005),(.0052,.0045,.0051),'ffcc82',sub=(7,5))
        form(name,'silk','Knot',(.056,.139,.173),(.036,.024,.025),'c02d27',sub=(12,7))
        for s in [-1,1]:
            pts=[(.055,.135,.182),(.066+s*.023,.122,.18),(.06+s*.043,.086,.2),(.07+s*.062,.031+.011*s,.19)]
            cloth_tail(name,'Spotty scarf',pts,[.016,.024,.018,.0002],lambda u,v:mix('a91c22','ec5840',.46+.33*sin(6*u)))
            for j in range(3):
                x,y,z=CubicSpline([0,.33,.67,1],pts)(.21+.249*j)
                form(name,'linen','Spot',(x+.008*sin(3.2*j),y,z+.005),(.0038,.0038,.0038),'ffe7b0',sub=(6,4))
name='look3'
def wrapped(u,v):
    a=u*TAU
    y=.115+.068*v+.015*cos(a*3)-.015*cos(a)
    k=.5+.5*cos(17*a+v*3.34)
    return tummy(a,y,.023+.006*sin(v*pi)),mix('315c5a','ffe3a1',smooth(.36,.6,k))
sheet(name,'silk','Striped neckerchief',272,12,wrapped)
form(name,'silk','Knot',(.148,.118,.133),(.04,.037,.031),'427468',(.1,.45,.17),sub=(12,8),e=.64)
for s in [-1,1]:
    cloth_tail(name,'Striped tail',[(.158,.119,.133),(.198,.112,.129),(.23,.081+.017*s,.13),(.278+.034*s,.018+.043*s,.129)],
         [.021,.034,.032,.018],lambda u,v:mix('3f6564','ffe2ac',smooth(.34,.66,.5+.5*sin(7.*pi*v+.26*u))))


from mathutils import Vector
from mathutils.bvhtree import BVHTree
def reverse(p):return (p[0],p[2],-p[1])
def linear(value):
    v=np.clip(np.array(value),0,1)
    return np.where(v>.04045,((v+.055)/1.055)**2.4,v/12.92)

# A model is editable down to its pieces in the Blender source.
# The runtime needs one draw per moving bone, not one per tuft or stitch.
styles=['fur','linen','glaze','shine','silk','brass','porcelain']
palettes={}
for mat in styles:
    m=bpy.data.materials.new(mat.title())
    m.use_nodes=True
    shader=m.node_tree.nodes.get('Principled BSDF')
    vertex=m.node_tree.nodes.new('ShaderNodeVertexColor');vertex.layer_name='Pigment'
    m.node_tree.links.new(vertex.outputs['Color'],shader.inputs['Base Color'])
    shader.inputs['Roughness'].default_value={'glaze':.19,'brass':.28,'silk':.42}.get(mat,.71)
    shader.inputs['Metallic'].default_value=.45 if mat=='brass' else .0
    palettes[mat]=m
app={}
scene.render.fps=60
for (part,mat),pieces in parts.items():
    for positions,faces,colours,title in pieces:
        data=bpy.data.meshes.new(title)
        data.from_pydata([axis(p) for p in positions],[],faces)
        tint=data.color_attributes.new(name='Pigment',type='FLOAT_COLOR',domain='POINT')
        rgba=np.column_stack([linear(colours),np.ones(len(colours))]).astype('f')
        tint.data.foreach_set('color',rgba.ravel())
        bm=bmesh.new()
        bm.from_mesh(data)
        bmesh.ops.remove_doubles(bm,verts=bm.verts[:],dist=.00004)
        bmesh.ops.dissolve_degenerate(bm,edges=bm.edges[:],dist=.00000005)
        if title=='Muzzle, cheek folds and brow':
            bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
            if bm.calc_volume(signed=True)<0:bmesh.ops.reverse_faces(bm,faces=bm.faces[:])
        bm.to_mesh(data);bm.free()
        data.update()
        for face in data.polygons:face.use_smooth=True
        obj=bpy.data.objects.new(title,data)
        scene.collection.objects.link(obj)
        obj.parent=bones[part]
        obj.data.materials.append(palettes[mat])
        obj['mimoFinish']=mat
        app.setdefault(part,[]).append(obj)
bones['hat'].rotation_euler=(.06,.301,.02)
bpy.context.view_layer.update()
# Bake short-range ambient occlusion on the dressed model. Offset in the
# normal direction to avoid self-intersections along decimated triangles.
pts=[];faces=[]
for part,objs in app.items():
    hidden=part in ('hat1','hat2','hat3','look1','look2','look3')
    for obj in objs:
        if hidden:
            obj.hide_render=True
            obj.hide_set(True)
            continue
        if part in ('look0','hat'):
            continue
        p=obj.matrix_world
        first=len(pts)
        pts.extend(p@v.co for v in obj.data.vertices)
        obj.data.calc_loop_triangles()
        faces.extend(tuple(first+j for j in f.vertices) for f in obj.data.loop_triangles)
bvh=BVHTree.FromPolygons(pts,faces,all_triangles=True)
ray_count=15
rays=[]
for k in range(ray_count):
    t=(k+.5)/ray_count
    a=k*2.39996323
    rays.append((cos(a)*sqrt(t),sin(a)*sqrt(t),sqrt(1-t)))
def depthShade(p,n):
    if n.length_squared<.0001:return 1.
    normal=n.normalized()
    u=normal.orthogonal().normalized()
    v=normal.cross(u)
    at=p+normal*.00135
    score=0
    for a,b,c in rays:
        d=bvh.ray_cast(at,u*a+v*b+normal*c,.085)[3]
        if d is not None:score+=(1-d/.085)**1.4
    return 1-.66*score/ray_count

def reduced(vertices,faces):
    # Collapse a real edge of one mesh at a time. Never join separate
    # cloth layers, open borders or vertices across material boundaries.
    if len(vertices)<1000:return []
    def minus(a,b):
        return a[0]-b[0], a[1]-b[1], a[2]-b[2]
    def cross(a,b):
        x,y,z=a;u,v,w=b
        return y*w-z*v,z*u-x*w,x*v-y*u
    def dot3(a,b):
        return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
    points=[tuple(map(int,v[:3])) for v in vertices]
    def normal(t):
        a,b,c=(points[i] for i in t)
        return cross(minus(b,a),minus(c,a))
    rows=[tuple(faces[i:i+3]) for i in range(0,len(faces),3)]
    before=list(map(normal,rows))
    refs=[set() for _ in vertices]
    edge_count={}
    for i,tri in enumerate(rows):
        for j,k in enumerate(tri):
            refs[k].add(i)
            edge=tuple(sorted((k,tri[j-1])))
            edge_count[edge]=1+edge_count.get(edge,0)
    border={i for e,n in edge_count.items() if n!=2 for i in e}
    def cost(a,b):
        v=vertices[a];w=vertices[b];delta=minus(points[a],points[b])
        if v[8]!=w[8] or v[8] not in (0,1,4):return 10**12
        if max(abs(int(v[j])-int(w[j])) for j in (5,6,7))>21:return 10**12
        d=dot3(delta,delta)
        if d<25 or d>(1150 if v[8]==0 else 670)**2:return 10**12
        return d+90*((v[3]-w[3])**2+(v[4]-w[4])**2)
    order=sorted((cost(a,b),a,b) for a,b in edge_count if a not in border and b not in border)
    def ring(v):
        return {k for t in refs[v] for k in rows[t] if k!=v}
    fixed=set()
    remained=len(rows)
    for score,a,b in order:
        if score>1150**2 or remained<.53*len(rows):break
        if not refs[a] or not refs[b] or (a in fixed and b in fixed):continue
        if a in fixed:a,b=b,a
        edge=refs[a]&refs[b]
        if len(edge)!=2 or len(ring(a)&ring(b))!=2:continue
        modified={}
        for i in refs[a]-edge:
            new=tuple(b if k==a else k for k in rows[i])
            N=normal(new);B=before[i];x=dot3(B,N)
            if x<=0 or x*x<.985*dot3(B,B)*dot3(N,N) or dot3(N,N)<100:break
            modified[i]=new
        else:
            for i in edge:
                for k in rows[i]:refs[k].discard(i)
                rows[i]=None
            for i,tri in modified.items():rows[i]=tri;refs[b].add(i)
            remained-=2
            fixed.add(b)
            refs[a].clear()
    low=[i for tri in rows if tri for i in tri]
    return low if len(low)<len(faces)*.966 else []
def pack_model():
    out=bytearray()
    layout=[]
    for part,items in app.items():
        attr=[];tri=[]
        for obj in items:
            first=len(attr)
            mat=obj['mimoFinish']
            p=obj.matrix_world;M=p.to_3x3()
            V=obj.data
            original=V.color_attributes['Pigment'].data
            for i,v in enumerate(V.vertices):
                weight=1. if mat=='shine' or obj.hide_render else depthShade(p@v.co,M@v.normal)
                c=np.array(original[i].color[:3])*[weight,weight**1.14,weight**1.08]
                original[i].color=(*list(c),1)
                srgb=np.where(c>.0031308,1.055*c**(1/2.4)-.055,c*12.92)
                x,y,z=unit(np.array(reverse(v.normal)))
                h=abs(x)+abs(y)+abs(z)
                x,y=x/h,y/h
                if z<0:x,y=math.copysign(1-abs(y),x),math.copysign(1-abs(x),y)
                point=[round(a*64000) for a in reverse(v.co)]
                assert max(map(abs,point))<32768
                attr.append([*point,round(x*127),round(y*127),*np.rint(np.clip(srgb,0,1)*255).astype(int),styles.index(mat)])
            tri.extend(first+j for f in V.loop_triangles for j in f.vertices)
        a=np.array(attr,dtype=np.int32)
        assert len(a)<65536
        low=reduced(attr,tri)
        layout.append([part,*offsets[part],len(a),len(tri),len(low)])
        # Delta-coded, planar attributes keep the streaming decoder small.
        for j in range(9):
            b=np.diff(a[:,j],prepend=0).astype('<i2' if j<3 else 'i1')
            out+=b.tobytes()
        out+=np.diff(np.array(tri+low),prepend=0).astype('<i2').tobytes()
    data=zlib.compress(out,9)
    s='// Generated by tools/mimo/sculpt.py. Coordinates are relative to the moving joints.\n'
    s+='// The mesh itself is files/mimo.bin, packed with zlib.\n'
    s+='export const joints = '+json.dumps(layout,separators=(',',':'))+'\nexport const bytes = '+str(len(out))+'\n'
    dest=base
    if len(os.sys.argv)>1:dest=Path(os.sys.argv[1])
    (dest/'files').mkdir(parents=True,exist_ok=True)
    (dest/'files'/'mimo.bin').write_bytes(data)
    (dest/'mimo-data.mjs').write_text(s)
    print('Mimo',len(pts),'vertices',len(faces),'triangles',len(data),'packed bytes',len(layout),'joints')
    print(layout)
pack_model()
scene.render.engine='CYCLES'
scene.cycles.samples=48
scene.world=bpy.data.worlds.new('Kitchen window')
scene.world.color=(.64,.753,.815)
def add_light(name,p,energy,size,color):
    light=bpy.data.lights.new(name,'AREA')
    light.energy=energy;light.shape='DISK';light.size=size;light.color=color
    obj=bpy.data.objects.new(name,light);scene.collection.objects.link(obj)
    obj.location=axis(p);obj.rotation_euler=(Vector((0,0,.35))-obj.location).to_track_quat('-Z','Y').to_euler()
add_light('Window',(-1,1.8,1.5),86,2,(1,.89,.73))
add_light('Fill',(2,.8,.41),33,1.5,(.63,.93,1))
add_light('Rim',(.82,1.5,-1),112,1,(1,.83,.63))
cam=bpy.data.objects.new('Portrait',bpy.data.cameras.new('Portrait'))
scene.collection.objects.link(cam);scene.camera=cam
cam.location=axis((.87,.59,2.4))
cam.rotation_euler=(Vector((0,0,.344))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.lens=83
scene.render.resolution_x=scene.render.resolution_y=1400
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(base/'Mimo.blend'),compress=True)
