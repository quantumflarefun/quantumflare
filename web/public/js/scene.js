// Quantum Flare scene: the user's logo is the crystal. A white beam enters it and leaves as a spectral fan;
// part of the crystal sits behind fluted glass that refracts it with a chromatic fringe on every rib.
// Everything is drawn from the logo texture in one fragment shader (WebGL 1).
(function () {
  "use strict";
  var VERT = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
  var FRAG = [
    "precision highp float;",
    "uniform sampler2D TX;uniform vec2 R;uniform float T;uniform vec2 M;uniform float I;uniform float E;",
    "uniform vec2 C;uniform float S;uniform float BEAM;uniform vec2 PANE;uniform vec2 DIR;uniform float RIB;",
    "float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}",
    "float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}",
    // visible spectrum, t=0 violet .. t=1 red
    "vec3 spec(float t){float hu=(1.0-clamp(t,0.,1.))*0.78;vec3 c=clamp(abs(fract(hu+vec3(0.,2./3.,1./3.))*6.-3.)-1.,0.,1.);return mix(c,vec3(1.),0.12);}",
    // one colour channel of the crystal: the logo, slowly turning, with light streaks pulled toward its centre
    "float ch(vec2 p,float k,vec3 m){",
    "  float a=T*0.02+M.x*0.06;float c=cos(a),s=sin(a);",
    "  vec2 q=mat2(c,-s,s,c)*p*k/(2.0*S*mix(0.55,1.0,I));",
    "  float ang=atan(q.y,q.x);float sh=0.55+0.45*sin(ang*11.0+T*0.9)*sin(ang*5.0-T*0.5);",
    "  float base=dot(max(texture2D(TX,q+0.5).rgb-0.045,0.0)*1.05,m);float acc=0.0;",
    "  for(int i=1;i<9;i++){float f=1.0-float(i)*0.028*sh;acc+=dot(max(texture2D(TX,q*f+0.5).rgb-0.045,0.0),m)*(1.0-float(i)/9.0);}",
    "  float inb=1.0-smoothstep(0.40,0.5,length(q));",
    // resolution-independent hairline rays, only where the logo is already bright: the HD detail layer
    "  vec2 dn=normalize(q+1e-5);float rr=length(q);",
    "  float det=pow(n2(dn*240.0+vec2(0.,T*0.03)),9.0)*0.9+pow(n2(dn*95.0-vec2(T*0.02,0.)),6.0)*0.45;",
    "  det*=base*smoothstep(0.02,0.09,rr)*(1.0-smoothstep(0.2,0.46,rr));",
    "  return (base*0.78+acc*0.07+det*0.5)*inb;}",
    "vec3 crystal(vec2 p,float d){return vec3(ch(p,1.0+d,vec3(1,0,0)),ch(p,1.0,vec3(0,1,0)),ch(p,1.0-d,vec3(0,0,1)));}",
    // the beam (in) and the spectral fan (out)
    "vec3 light(vec2 p){",
    "  vec2 dir=normalize(DIR+vec2(0.,M.y*0.05));vec2 nrm=vec2(-dir.y,dir.x);",
    "  float u=dot(p,dir),v=dot(p,nrm);vec3 col=vec3(0.);",
    "  float head=mix(-3.0,0.0,smoothstep(0.0,0.42,I));",
    "  if(u<0.0){float d=abs(v);float core=exp(-d*d/0.000004);float glow=0.0011/(d+0.004)*exp(-d*14.0);",
    "    col+=vec3(1.0)*(core*0.9+glow*0.5)*step(u,head)*(1.0-smoothstep(-S*0.5,-S*0.1,u))*BEAM;}",
    "  float open=smoothstep(0.42,0.95,I)*BEAM+max(E,0.0);",
    "  if(u>0.0&&open>0.0){float sp=0.13+0.02*sin(T*0.4);float t=atan(v,u)/sp*0.5+0.5;",
    "    float inside=smoothstep(0.0,0.25,t)*(1.0-smoothstep(0.75,1.0,t));",
    "    float bands=0.94+0.06*sin(t*40.0+T*0.6);",
    "    float k=inside*bands*exp(-u*0.9)*smoothstep(S*0.25,S*0.95,u);",
    "    col+=spec(t)*k*0.42*open*(0.75+0.25*sin(T*0.7+u*3.0));}",
    "  return col;}",
    "vec3 scene(vec2 p,float d){float g=mix(1.0,1.0+0.5*E,step(0.0,E))*mix(1.0,0.45,step(E,-0.01)*(-E));return crystal(p,d)*smoothstep(0.3,0.85,I)*g+light(p)+vec3(1.0)*0.12*exp(-dot(p,p)*90.0)*smoothstep(0.32,0.45,I)*(1.0-smoothstep(0.5,1.0,I));}",
    "void main(){",
    "  vec2 p=(gl_FragCoord.xy-0.5*R)/min(R.x,R.y)-C;",
    "  float x0=PANE.x+M.x*0.02,x1=PANE.y+M.x*0.02;vec3 col;",
    "  if(p.x>x0&&p.x<x1){",
    "    float f=fract((p.x-x0)/RIB);float cv=(f-0.5);",
    "    float str=0.05*(1.0-0.35*max(E,0.0));vec2 o=vec2(cv*str,0.0);",
    "    col=vec3(scene(p+o*1.0,0.0).r,scene(p+o*1.22,0.0).g,scene(p+o*1.45,0.0).b);",
    "    col*=0.82+0.18*sin(f*3.14159);",
    "    col+=vec3(0.035)*smoothstep(0.82,1.0,f)+vec3(0.02)*smoothstep(0.12,0.0,f);",
    "    float fr=max(-E,0.0);col=mix(col,vec3(dot(col,vec3(0.33)))*0.6,fr*0.5);",
    "    float e0=exp(-pow((p.x-x0)/0.0016,2.0)),e1=exp(-pow((p.x-x1)/0.0016,2.0));",
    "    col+=(e0+e1)*0.22*exp(-abs(p.y)/S*1.1)*mix(vec3(0.75,0.85,1.0),vec3(1.0,0.85,0.7),gl_FragCoord.y/R.y)*I;",
    "  } else col=scene(p,0.014);",
    "  col=col/(1.0+max(col-1.0,0.0));",
    "  col+=(h(gl_FragCoord.xy+fract(T)*61.0)-0.5)*0.022;",
    "  gl_FragColor=vec4(max(col,0.0),1.0);}",
  ].join("\n");

  function Scene(canvas, opts) {
    opts = opts || {};
    var gl = canvas.getContext("webgl", { antialias: false, alpha: false, premultipliedAlpha: false });
    if (!gl) { canvas.classList.add("nogl"); return null; }
    function sh(t, src) { var s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
    var pr = gl.createProgram();
    try { gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error("link"); }
    catch (err) { canvas.classList.add("nogl"); return null; }
    gl.useProgram(pr);
    var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    var U = {}; ["TX", "R", "T", "M", "I", "E", "C", "S", "BEAM", "PANE", "DIR", "RIB"].forEach(function (k) { U[k] = gl.getUniformLocation(pr, k); });
    var tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0]));
    ["TEXTURE_WRAP_S", "TEXTURE_WRAP_T"].forEach(function (k) { gl.texParameteri(gl.TEXTURE_2D, gl[k], gl.CLAMP_TO_EDGE); });
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.uniform1i(U.TX, 0);

    var st = { t: opts.t || 0, i: opts.i != null ? opts.i : 1, e: 0, mx: 0, my: 0, tx: 0, ty: 0, beam: opts.beam != null ? opts.beam : 1, run: false, ready: false, q: 1, tw: {} };
    var L = { c: [0.3, 0], s: 0.38, pane: [-0.36, -0.06], dir: [1, -0.42], rib: 0.022 };
    function size() {
      var d = Math.max(0.5, Math.min(window.devicePixelRatio || 1, opts.maxDpr || 1.5) * st.q), w = canvas.clientWidth, h = canvas.clientHeight;
      var W = Math.max(1, w * d | 0), H = Math.max(1, h * d | 0);
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; gl.viewport(0, 0, W, H); }
      if (opts.layout) L = opts.layout(w, h);
    }
    function draw() {
      if (!st.ready) return;
      size(); st.mx += (st.tx - st.mx) * 0.045; st.my += (st.ty - st.my) * 0.045;
      gl.uniform2f(U.R, canvas.width, canvas.height); gl.uniform1f(U.T, st.t); gl.uniform2f(U.M, st.mx, st.my);
      gl.uniform1f(U.I, st.i); gl.uniform1f(U.E, st.e); gl.uniform1f(U.BEAM, st.beam);
      gl.uniform2f(U.C, L.c[0], L.c[1]); gl.uniform1f(U.S, L.s); gl.uniform2f(U.PANE, L.pane[0], L.pane[1]);
      gl.uniform2f(U.DIR, L.dir[0], L.dir[1]); gl.uniform1f(U.RIB, L.rib);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    var last = 0;
    // adaptive quality: if frames run slow, render fewer pixels instead of stuttering
    var acc = 0, cnt = 0;
    function loop(now) {
      if (!st.run) return; var dt = now - last; st.t += Math.min(0.05, dt / 1000); last = now;
      if (dt < 200) { acc += dt; cnt++; if (cnt === 45) { if (acc / cnt > 24 && st.q > 0.45) st.q *= 0.8; acc = 0; cnt = 0; } }
      draw(); requestAnimationFrame(loop);
    }
    canvas.addEventListener("webglcontextlost", function (e) { e.preventDefault(); st.run = false; st.ready = false; canvas.classList.add("nogl"); });
    var api = {
      state: st, draw: draw,
      pointer: function (x, y) { st.tx = x; st.ty = y; },
      pause: function () { st.run = false; },
      play: function () { if (!st.run) { st.run = true; last = performance.now(); requestAnimationFrame(loop); } },
      tween: function (key, to, ms, done) { var from = st[key], t0 = performance.now(), id = (st.tw[key] || 0) + 1; st.tw[key] = id; (function k(now) { if (st.tw[key] !== id) return; var u = Math.min(1, (now - t0) / ms), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; st[key] = from + (to - from) * e; if (!st.run) draw(); if (u < 1) requestAnimationFrame(k); else if (done) done(); })(t0); },
      flare: function () { if (st.flaring) return; st.flaring = true; var base = st.e; api.tween("e", 1.5, 260, function () { api.tween("e", base, 1800, function () { st.flaring = false; }); }); },
      ready: new Promise(function (ok) {
        var img = new Image(); img.decoding = "async";
        img.onload = function () { gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img); if ((img.width & (img.width - 1)) === 0 && img.width === img.height) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); } st.ready = true; draw(); ok(api); };
        img.onerror = function () { canvas.classList.add("nogl"); ok(null); };
        img.src = opts.src || "/img/logo-2k.jpg";
      }),
    };
    return api;
  }
  window.QuantumScene = Scene;
})();
