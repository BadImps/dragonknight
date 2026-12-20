"""Blender 4.5: blender -b -t 2 --python-exit-code 1 -P tools/forge_creatures.py

Original Dragonknight bestiary. Design coordinates are (right, forward, up).
Each creature is one flat-shaded, vertex-painted skin with rigid joint weights.
"""
from math import cos, sin, pi, radians
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'art' / 'creatures'
GAME = ROOT / '3d' / 'models' / 'fantasy' / 'creatures'
SOURCE.mkdir(parents=True, exist_ok=True)
SIDES = (-1, 1)
INK, BONE, GOLD, LAVA = '171328', 'ffe8af', 'ffbf36', 'ff4916'
ICE, SEA, RUBY = '87ffff', '147b93', 'fa2862'


def xyz(point):
    x, y, z = point
    return (x, -y, z)


def bone(name, pivot, parent='body'):
    joints[name] = (pivot, parent)
    return name


def loft(joint, paint, rings):
    """Stitch cross-sections. Caps and sides get consistent normals on bake."""
    start = len(vertices)
    n = len(rings[0])
    for ring in rings:
        vertices.extend(map(xyz, ring))
    weights.setdefault(joint, []).extend(range(start, len(vertices)))
    first = len(faces)
    faces.append(list(range(start, start+n)))
    for k in range(len(rings)-1):
        for i in range(n):
            a, b = start+k*n+i, start+k*n+(i+1) % n
            faces.append([a, b, b+n, a+n])
    faces.append(list(range(len(vertices)-n, len(vertices))))
    paints.extend([paint]*(len(faces)-first))


def shell(joint, paint, sections, n=10, upright=False):
    # Each section specifies axis position, centre, width and depth radii.
    rings = []
    for axis, centre, width, depth in sections:
        ring = []
        for i in range(n):
            theta = (i+.5)*2*pi/n
            x, h = width*cos(theta), centre+depth*sin(theta)
            ring.append((x, h, axis) if upright else (x, axis, h))
        rings.append(ring)
    loft(joint, paint, rings)


def gem(joint, paint, centre, radii, n=8, angle=0):
    x, y, z = centre
    w, d, h = radii
    rings = []
    for t, r in [(-.96, .38), (-.42, .94), (.29, 1), (.92, .46)]:
        ring = []
        for i in range(n):
            theta = (i+.5)*2*pi/n
            a, b = w*r*cos(theta), h*t
            ring.append((x+a*cos(angle)-b*sin(angle), y+d*r*sin(theta),
                         z+b*cos(angle)+a*sin(angle)))
        rings.append(ring)
    loft(joint, paint, rings)


def horn(joint, paint, points, n=7):
    """Tapered sweep through (x,y,z,radius) control points."""
    path = [Vector(p[:3]) for p in points]
    axis = Vector((1, 0, 0))
    rings = []
    for i, p in enumerate(path):
        tangent = (path[min(i+1, len(path)-1)]-path[max(i-1, 0)]).normalized()
        if abs(axis.dot(tangent)) > .98:
            axis = tangent.orthogonal()
        v = tangent.cross(axis).normalized()
        axis = v.cross(tangent).normalized()
        radius = max(.003, points[i][3])
        rings.append([p+radius*(axis*cos(k*2*pi/n)+v*sin(k*2*pi/n)) for k in range(n)])
    loft(joint, paint, rings)


def eyes(joint, x, y, z, size, colour):
    for s in SIDES:
        for dy, scale, paint in [(0, 1.45, INK), (.42, 1, colour), (.76, .4, 'fffbd9')]:
            gem(joint, paint, (s*x, y+dy*size, z),
                (size*scale, size*.45, size*.52*scale), 6, s*.32)


def beast(kind):
    boar, stag = kind == 'ThornBoar', kind == 'GlacierStag'
    hide, trim, glow = {
        'ThornBoar': ('633032', 'a35a35', 'b8ed42'),
        'GlacierStag': ('214175', '499fd4', ICE),
        'FireWolf': ('362139', '8f2631', LAVA),
    }[kind]
    h = 1.54 if stag else 1.02
    w = .63 if boar else .43
    shell('body', hide, [(-1.16, h, .19, .26), (-.84, h, w, w),
                         (-.27, h, w*.9, w*.84), (.46, h, w*1.09, w*1.2),
                         (.86, h+.12, w, w), (1, h+.18, .23, .3)], 12)
    head_z = h+(1.04 if stag else -.05 if boar else .37)
    head = bone('head', (0, .74, h+.24))
    horn(head, hide, [(0, .52, h, w), (0, .85, (head_z+h)/2, w*.95),
                      (0, 1.04, head_z, .31)], 10)
    shell(head, trim, [(.85, head_z, .27, .31), (1.17, head_z, w*.9, w*.87),
                       (1.41, head_z-.05, w*.74, .28), (1.76, head_z-.17, .19, .15)], 10)
    gem(head, '432333' if boar else INK, (0, 1.76, head_z-.13),
        (.29, .14, .21) if boar else (.17, .095, .1))
    eyes(head, w*.49, 1.44, head_z+(.115 if boar else .055), .096, glow if stag else GOLD)
    if not boar and not stag:
        gem(head, INK, (0, 1.604, head_z-.246), (.205, .234, .056))
        gem(head, 'db653b', (0, 1.57, head_z-.311), (.173, .217, .063))
    for s in SIDES:
        if boar:
            gem(head, INK, (.116*s, 1.89, head_z-.12), (.05, .028, .07))
            horn(head, BONE, [(.24*s, 1.48, head_z-.26, .112),
                              (.47*s, 1.7, head_z-.19, .094), (.63*s, 1.79, head_z+.02, .062),
                              (.65*s, 1.76, head_z+.32, 0)])
        else:
            if not stag:
                horn(head, BONE, [(s*.174, 1.683, head_z-.185, .047),
                                  (s*.158, 1.699, head_z-.364, 0)], 5)
            horn(head, ICE if stag else GOLD, [(.12*s, 1.32, head_z+.21, .051),
                                                (.35*s, 1.08, head_z+.23, 0)])
            horn(head, trim, [(.25*s, 1.21, head_z-.065, .14),
                              (.53*s, .96, head_z-.24, 0)])
        reach = .72 if stag or boar else .4
        horn(head, hide, [(.21*s, 1, head_z+.14, .19),
                          (.36*s, .95, head_z+.33, .145),
                          (reach*s, .8, head_z+(.43 if stag or boar else .68), 0)])
        if stag:
            horn(head, ICE, [(.18*s, 1, head_z+.21, .1), (.42*s, .91, 3.2, .086),
                             (.96*s, .72, 3.52, .069), (1.17*s, .53, 4.17, 0)], 6)
            for k in range(3):
                x, z = .43+k*.24, 3.2+k*.145
                horn(head, 'cefaff', [(s*x, .91-.09*k, z, .065),
                                     (s*(x-.08), .98, z+.32, .044),
                                     (s*(x-.16), .83, z+.65, 0)], 5)
        for front in SIDES:
            x, y = s*w*.65, front*.7
            side = 'L' if s > 0 else 'R'
            leg = bone(('front' if front > 0 else 'rear')+side, (x, y, h))
            foot = bone('knee'+leg, (x, y-.126, h*.52), leg)
            horn(leg, hide, [(x, y, h+.18, w*.44), (x, y, h*.8, w*.52),
                             (x, y-.126, h*.52, w*.275)], 8)
            horn(foot, trim, [(x, y-.126, h*.55, w*.29), (x, y, .21, w*.2),
                              (x, y, .105, w*.23)])
            gem(foot, INK, (x, y+.07, .117), (w*.31, .21, .12))
            gem(foot, glow if not boar else '839534', (x, y-.026, .26), (w*.25, .132, .05))
        for i in range(5):
            if stag:
                horn(head, 'acecff', [(.16*s, .97, 2.33-.12*i, .13),
                                       (.27*s, 1.13, 2.02-.16*i, 0)], 5)
            elif boar:
                y = .65-.34*i
                gem('body', '537338', (.31*s, y, 1.46), (.29, .31, .14), 6, -s*.55)
                horn('body', 'b2d855', [(.38*s, y, 1.48, .104), (.67*s, y-.22, 1.89-.046*i, 0)])
            else:
                y = .85-.23*i
                horn('body', LAVA if i%2 else 'da3019',
                     [(.24*s, y, 1.28, .21), (.39*s, y-.16, 1.53-.05*i, .145),
                      (.44*s, y-.53, 1.9-.09*i, 0)])
    tail = bone('tail', (0, -.93, h))
    if boar:
        for i in range(7):
            y = .81-.245*i
            horn('body', '7b9e3a', [(0, y, 1.5, .16), (0, y-.35, 2.15-.056*i, 0)])
        horn(tail, trim, [(0, -.98, h, .064), (0, -1.32, 1.32, .042), (0, -1.25, 1.58, 0)])
    elif stag:
        gem(tail, ICE, (0, -1.075, h+.13), (.14, .23, .21))
        gem(head, ICE, (0, 1.37, 2.8), (.085, .056, .16), 4)
    else:
        for i in range(5):
            y = .89-i*.24
            horn('body', GOLD, [(0, y, 1.48, .17), (0, y-.15, 1.84-.06*i, .11),
                                (0, y-.39, 2.16-.11*i, 0)])
        horn(tail, trim, [(0, -.87, h+.09, .18), (0, -1.33, h, .24), (0, -1.84, h+.32, .17)])
        horn(tail, LAVA, [(0, -1.42, h, .19), (0, -1.83, h+.32, .24),
                          (0, -2.13, h+.51, .105), (0, -2.17, h+.86, 0)])
        horn(tail, GOLD, [(0, -1.67, 1.48, .12), (0, -1.82, 1.89, 0)])


def golem():
    stone, rim = '3a3046', '75505a'
    shell('body', stone, [(.77, 0, .4, .31), (1.28, 0, .54, .38),
                          (1.98, 0, 1.02, .53), (2.35, 0, .86, .48),
                          (2.47, 0, .51, .31)], 10, True)
    head = bone('head', (0, 0, 2.26))
    gem(head, INK, (0, .24, 2.57), (.43, .38, .49))
    eyes(head, .15, .58, 2.62, .115, GOLD)
    for i in range(3):
        gem('body', [rim, LAVA, GOLD][i], (0, .51+.077*i, 1.88),
            (.41-.107*i, .125, .54-.13*i), 4)
    for s in SIDES:
        a = bone('arm'+str(s), (s*.91, 0, 2.14))
        leg = bone('leg'+str(s), (s*.4, 0, 1.02))
        gem(leg, INK, (s*.4, 0, .72), (.35, .33, .51))
        gem(leg, LAVA, (s*.42, 0, .53), (.34, .35, .11))
        gem(leg, stone, (s*.44, .08, .285), (.435, .55, .29))
        for i in range(3):
            gem('body', rim, (s*(.41+.105*i), .314, 1.43+i*.225), (.31, .17, .13), 6, s*.47)
            horn(a, LAVA if i != 1 else GOLD, [(s*(.86+i*.22), 0, 2.39-i*.08, .125),
                                                (s*(1+i*.34), -.18, 2.92-i*.08, 0)], 5)
        gem(a, rim, (s*1.06, 0, 2.16), (.64, .63, .48), 7, -s*.23)
        gem(a, INK, (s*1.23, 0, 1.78), (.35, .34, .47))
        gem(a, LAVA, (s*1.31, .075, 1.53), (.37, .36, .165))
        gem(a, stone, (s*1.35, .18, 1.17), (.515, .53, .52), 7)
        for i in range(3):
            gem(a, '523744', (s*(1.07+.245*i), .58, 1.02), (.137, .19, .25), 6)
            gem(a, LAVA, (s*(1.07+.245*i), .728, 1.071), (.098, .049, .043), 5)
        horn(head, rim, [(s*.26, .24, 2.73, .165), (s*.51, .17, 3, .1), (s*.55, .1, 3.36, 0)])


def shellfish(crab):
    main, edge, accent = (SEA, '1ad8c1', 'ff6449') if crab else ('96382b', 'ffac2d', 'e95918')
    width = 1.15 if crab else .58
    shell('body', main, [(-1.08, .68, width*.44, .24), (-.42, .69, width, .53),
                         (.33, .64, width, .48), (.88, .64, width*.56, .275)])
    eyes('body', .22, .858, .738, .14, GOLD)
    for i in range(4):
        gem('body', edge if i == 0 else main, (0, .4-i*.34, .914),
            (width*(.83-.04*i), .25, .27), 8)
    for s in SIDES:
        claw = bone('claw'+str(s), (width*.62*s, .39, .6))
        x = s*(width+.37)
        horn(claw, INK, [(width*.55*s, .38, .59, .16), (x, .49, .43, .18), (x, 1, .8, .21)])
        gem(claw, accent, (x, 1.17, .84), (.45, .51, .39))
        for k in SIDES:
            horn(claw, accent if k == s else edge, [(x+k*.16, 1.27, .84+k*s*.12, .20),
                 (x+k*.23, 1.65, .91+k*s*.255, .144), (x+k*.07-s*.28, 2, .99+k*s*.145, 0)])
            horn(claw, BONE, [(x+k*.17, 1.72, .95+k*s*.22, .071),
                               (x+k*.09, 1.75, .95+k*s*.085, 0)], 5)
        for i in range(4):
            y = .38-i*.37
            leg = bone('shellleg'+str(i)+str(s), (width*.61*s, y, .6))
            outer = s*(width+.59-.04*i)
            horn(leg, INK, [(width*.58*s, y, .55, .122), (outer, y-.14, .72, .111),
                             (outer+s*.27, y-.29, .015, .02)], 6)
            gem(leg, edge, (outer, y-.14, .72), (.147, .16, .129), 6)
        if crab:
            for k in range(3):
                horn('body', accent, [(s*(.63+.16*k), -.49, .93, .112),
                      (s*(.78+.22*k), -.61, 1.49-.13*k, .009)], 6)
            gem('body', BONE, (s*.51, .32, 1.168), (.18, .157, .117), 6)
        else:
            horn('body', BONE, [(s*.17, .75, .58, .095), (s*.22, 1.04, .49, .055),
                                (s*.086, 1.19, .57, 0)])
    if not crab:
        parent = 'body'
        arc = [(-.8, .73), (-1.23, .94), (-1.37, 1.42), (-1.19, 1.89),
               (-.78, 2.14), (-.27, 2.12), (.085, 1.92)]
        for i, ((y, z), (b, h)) in enumerate(zip(arc, arc[1:])):
            parent = bone('sting'+str(i), (0, y, z), parent)
            horn(parent, main, [(0, y, z, .17), (0, (y+b)/2, (z+h)/2, .235), (0, b, h, .15)])
            gem(parent, edge, (0, b, h), (.172, .172, .172), 7)
        horn(parent, INK, [(0, .05, 1.97, .17), (0, .32, 1.83, .126), (0, .4, 1.49, 0)])


def bat():
    plum = '412051'
    gem('body', plum, (0, 0, .89), (.39, .39, .68))
    gem('body', '9c45a8', (0, .28, .89), (.27, .19, .45))
    head = bone('head', (0, 0, 1.12))
    gem(head, INK, (0, .09, 1.28), (.55, .44, .45))
    eyes(head, .214, .463, 1.34, .134, RUBY)
    gem(head, '9e456d', (0, .54, 1.203), (.14, .084, .081), 5)
    for s in SIDES:
        horn(head, plum, [(.32*s, .04, 1.4, .22), (.53*s, .01, 1.75, .168), (.59*s, -.1, 2.18, 0)])
        horn(head, RUBY, [(.39*s, .19, 1.51, .083), (.55*s, .128, 1.94, 0)])
        horn(head, BONE, [(.143*s, .432, 1.14, .061), (.122*s, .49, .91, 0)])
        horn('body', INK, [(.152*s, 0, .56, .12), (.24*s, .063, .26, .09), (.19*s, .24, .12, 0)])
        wing = bone('wing'+str(s), (.28*s, 0, 1.04))
        wrist = (1.15*s, .15, 1.79)
        horn(wing, plum, [(.18*s, 0, 1, .134), (*wrist, .102), (2.51*s, -.12, 1.26, .025)])
        horn(wing, BONE, [(*wrist, .077), (1.29*s, .21, 2.08, 0)])
        tips = [(.25, .56), (.77, .11), (1.48, .24), (2.12, .53), (2.51, 1.26)]
        for i, (x, z) in enumerate(tips):
            horn(wing, plum, [(*wrist, .063), (s*x, -.12, z, .019)], 5)
            if i:
                a, b = tips[i-1]
                panel = [wrist, (s*a, -.12, b), (s*(a+x)/2, -.11, (b+z)/2+.235), (s*x, -.12, z)]
                loft(wing, '9131a7' if i%2 else '702294',
                     [[(u, v+offset, w) for u, v, w in panel] for offset in (-.022, .022)])


def animate(rig):
    rig.animation_data_create()
    for clip, frames in [('Idle', 40), ('Walk', 20), ('Attack', 16), ('Death', 20)]:
        action = bpy.data.actions.new(clip)
        action.use_fake_user = True
        rig.animation_data.action = action
        for frame in range(0, frames+1, 2):
            t = frame/frames
            phase = 2*pi*t
            stride = sin(phase) if clip == 'Walk' else 0
            strike = sin(pi*t)**3 if clip == 'Attack' else 0
            fall = t*t if clip == 'Death' else 0
            for p in rig.pose.bones:
                key = p.name
                sign = -1 if key.endswith('L') or key.endswith('-1') else 1
                x = y = z = 0
                if key == 'body':
                    lift = (.078 if clip == 'Walk' else .029)*sin(phase)**2
                    p.location = (0, -.32*strike, lift-.48*fall)
                    p.keyframe_insert('location', frame=frame)
                    x, y = 9*strike, 3*stride+74*fall
                elif key == 'head':
                    x = 3*sin(phase)+22*strike
                elif key.startswith(('front','rear','leg')):
                    x = 24*stride*sign*(-1 if key.startswith('rear') else 1)
                elif key.startswith('knee'):
                    x = -25*max(0, stride*sign*(-1 if 'rear' in key else 1))
                elif key.startswith('wing'):
                    y = sign*(42*sin(phase)-32*fall)
                    z = -sign*24*strike
                elif key.startswith('arm'):
                    x = sign*26*stride-83*strike
                elif key.startswith('claw'):
                    z = sign*(7*sin(phase)+28*strike)
                elif key.startswith('shellleg'):
                    z = sign*17*stride*(-1)**int(key[8])
                    y = -sign*max(0, z*.46)
                elif key.startswith('sting'):
                    x = 2*sin(phase+int(key[-1])*.38)+9*strike
                elif key == 'tail':
                    z = 16*sin(phase)
                p.rotation_mode = 'XYZ'
                p.rotation_euler = tuple(map(radians, (x, y, z)))
                p.keyframe_insert('rotation_euler', frame=frame)
    rig.animation_data.action = bpy.data.actions['Idle']


def bake(name):
    scene = bpy.context.scene
    scene.render.fps = 24
    scene.frame_start, scene.frame_end = 0, 40
    data = bpy.data.armatures.new(name)
    rig = bpy.data.objects.new(name+'Rig', data)
    scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for key, (pivot, parent) in joints.items():
        joint = data.edit_bones.new(key)
        joint.head = xyz(pivot)
        joint.tail = joint.head+Vector((0, .18, 0))
        if parent:
            joint.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    colour = mesh.color_attributes.new(name='Paint', type='BYTE_COLOR', domain='POINT')
    for polygon, paint in zip(mesh.polygons, paints, strict=True):
        rgba = [v/255 for v in bytes.fromhex(paint)]+[1]
        for index in polygon.vertices:
            colour.data[index].color_srgb = rgba
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    obj.parent = rig
    obj.modifiers.new('Skeleton', 'ARMATURE').object = rig
    for key, indices in weights.items():
        obj.vertex_groups.new(name=key).add(indices, 1, 'REPLACE')
    material = bpy.data.materials.new('Painted facets')
    material.use_nodes = True
    tree = material.node_tree
    paint = tree.nodes.new('ShaderNodeVertexColor')
    paint.layer_name = 'Paint'
    tree.links.new(paint.outputs['Color'], tree.nodes['Principled BSDF'].inputs['Base Color'])
    obj.data.materials.append(material)
    animate(rig)
    scene.frame_set(0)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE/(name+'.blend')), compress=True)
    bpy.ops.export_scene.gltf(filepath=str(GAME/(name+'.glb')), export_format='GLB',
                              export_animation_mode='ACTIONS', export_anim_single_armature=True,
                              export_frame_step=2, export_vertex_color='ACTIVE', export_yup=True)


for creature in ('ThornBoar', 'FireWolf', 'GlacierStag', 'FireGolem', 'TideCrab', 'SunScorpion', 'DuskBat'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    vertices, faces, paints, joints, weights = [], [], [], {}, {}
    bone('body', (0, 0, 1), None)
    if creature == 'FireGolem':
        golem()
    elif creature in ('TideCrab', 'SunScorpion'):
        shellfish(creature == 'TideCrab')
    elif creature == 'DuskBat':
        bat()
    else:
        beast(creature)
    bake(creature)
