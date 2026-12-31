import bpy,numpy as np
def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def mesh(name,P,F,uv=None):
    m=bpy.data.meshes.new(name); m.from_pydata([(p[0],-p[2],p[1]) for p in P],[],[list(map(int,f)) for f in F]); m.update(); o=bpy.data.objects.new(name,m); bpy.context.scene.collection.objects.link(o); return o
def back(co): return np.stack([co[:,0],co[:,2],-co[:,1]],1)
def drape(P,F,pin,colP,colT,frames=70,stiff=8,bend=.6,mass=.25,dist=.006,self_col=False,extra=None):
    """P,F cloth grid; pin 0..1 per vertex; body collider. returns settled positions"""
    clear(); sc=bpy.context.scene; sc.gravity=(0,0,-9.81); body=mesh('body',colP,colT); c=body.modifiers.new('c','COLLISION'); body.collision.thickness_outer=dist; body.collision.cloth_friction=12
    o=mesh('cloth',P,F); vg=o.vertex_groups.new(name='pin')
    for i,w in enumerate(pin):
        if w>0: vg.add([i],float(w),'REPLACE')
    m=o.modifiers.new('cl','CLOTH'); s=m.settings; s.quality=10; s.mass=mass; s.tension_stiffness=s.compression_stiffness=stiff*3; s.shear_stiffness=stiff; s.bending_stiffness=bend; s.tension_damping=s.compression_damping=12; s.shear_damping=8; s.bending_damping=.6; s.air_damping=2; s.vertex_group_mass='pin'; s.pin_stiffness=5
    m.collision_settings.collision_quality=4; m.collision_settings.distance_min=dist; m.collision_settings.use_self_collision=self_col; m.collision_settings.self_distance_min=.004
    m.point_cache.frame_start=1; m.point_cache.frame_end=frames; sc.frame_start=1; sc.frame_end=frames
    for f in range(1,frames+1): sc.frame_set(f)
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); co=np.array([v.co[:] for v in e.vertices]); return back(co)
def decimate(P,W,UV,K,T,target,protect=None):
    """collapse that respects uv seams, weights and protected vertices. returns new arrays"""
    clear(); o=mesh('m',P,T); me=o.data; ul=me.uv_layers.new(name='uv'); li=np.array([l.vertex_index for l in me.loops]); ul.data.foreach_set('uv',UV[li].astype('f').ravel())
    gs=[o.vertex_groups.new(name=str(i)) for i in range(W.shape[1])]
    for g in range(W.shape[1]):
        for i in np.where(W[:,g]>.004)[0]: gs[g].add([int(i)],float(W[i,g]),'REPLACE')
    ks=o.vertex_groups.new(name='k'); [ks.add([int(i) for i in np.where(K==k)[0]],k/4+.01,'REPLACE') for k in np.unique(K)]
    if protect is not None:
        pg=o.vertex_groups.new(name='prot'); [pg.add([i],float(w),'REPLACE') for i,w in enumerate(protect)]
    # weld duplicate seam vertices first so the surface stays closed
    bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.object.mode_set(mode='OBJECT')
    d=o.modifiers.new('d','DECIMATE'); d.ratio=min(1,target/len(o.data.polygons)); d.use_collapse_triangulate=True
    if protect is not None: d.vertex_group='prot'; d.invert_vertex_group=True; d.vertex_group_factor=1.0
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); co=back(np.array([v.co[:] for v in e.vertices])); n=W.shape[1]; w=np.zeros((len(co),n)); k=np.zeros(len(co))
    for i,v in enumerate(e.vertices):
        for g in v.groups:
            if g.group<n: w[i,g.group]=g.weight
            elif g.group==n: k[i]=round((g.weight-.01)*4)
    uvd=e.uv_layers[0].data; key={}; vs=[]; us=[]; Tn=[]
    for t in e.loop_triangles:
        r=[]
        for vi,l in zip(t.vertices,t.loops):
            u=uvd[l].uv; kk=(vi,round(u[0]*8192),round(u[1]*8192)); j=key.get(kk)
            if j is None: j=key[kk]=len(vs); vs.append(vi); us.append((u[0],u[1]))
            r.append(j)
        Tn.append(r)
    vs=np.array(vs); W2=w[vs]; W2/=np.maximum(W2.sum(1,keepdims=True),1e-6); return co[vs],W2,np.array(us),k[vs].astype(int),np.array(Tn)
