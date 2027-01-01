import { materialNodes } from './schema.mjs'
import { parameterLimit } from '../render/surface-kernels.mjs'

// Smooth value noise on a small integer lattice. Every hash intermediate
// remains below 2^24. The same corner values are used by GLSL and WGSL.
function lattice(wg) {
  const v = wg ? 'vec3f' : 'vec3',
    f = wg ? 'f32' : 'float'
  const def = (name, params) =>
    (wg ? 'fn ' : 'float ') +
    name +
    '(' +
    params.map(([k, t]) => (wg ? k + ':' + t : t + ' ' + k)).join(',') +
    ')' +
    (wg ? '->f32' : '')
  const letf = wg ? 'let' : 'float',
    letv = wg ? 'let' : v
  return [
    def('vgHash', [['p', v]]) + '{',
    letv + ' q=p-251.0*floor(p/251.0);',
    letf + ' r=dot(q,' + v + '(19.0,43.0,73.0));',
    letf + ' s=r-251.0*floor(r/251.0);',
    letf + ' h=s*(s+71.0)+q.x*q.z+q.y*17.0;',
    'return (h-251.0*floor(h/251.0))/250.0;',
    '}',
    def('vgNoise', [['p', v]]) + '{',
    letv + ' lo=floor(p);',
    letv + ' u=fract(p);',
    letv + ' t=u*u*(' + v + '(3.0)-2.0*u);',
    letv + ' x=' + v + '(1.0,0.0,0.0);',
    letv + ' y=' + v + '(0.0,1.0,0.0);',
    letv + ' z=' + v + '(0.0,0.0,1.0);',
    letf + ' a=mix(vgHash(lo),vgHash(lo+x),t.x);',
    letf + ' b=mix(vgHash(lo+y),vgHash(lo+x+y),t.x);',
    letf + ' c=mix(vgHash(lo+z),vgHash(lo+x+z),t.x);',
    letf + ' d=mix(vgHash(lo+y+z),vgHash(lo+x+y+z),t.x);',
    'return mix(mix(a,b,t.y),mix(c,d,t.y),t.z);',
    '}',
    def('vgFbm', [
      ['u', v],
      ['g', f],
    ]) + '{',
    letf + ' a=vgNoise(u);',
    letf + ' b=vgNoise(u.yzx*2.01+' + v + '(7.0,31.0,3.0));',
    letf + ' c=vgNoise(u.zxy*4.05+' + v + '(13.0,9.0,27.0));',
    letf + ' d=vgNoise(u*8.11+' + v + '(43.0,17.0,11.0));',
    'return (a+g*(b+g*(c+g*d)))/(1.0+g*(1.0+g*(1.0+g)));',
    '}',
  ].join('\n')
}

export function compile(plan, wg) {
  const f = wg ? 'f32' : 'float',
    v = wg ? 'vec3f' : 'vec3'
  const common = [
    wg
      ? '@group(3) @binding(0) var<uniform> vgData:array<vec4f,' + parameterLimit + '>;'
      : 'in vec3 vgLocal;',
  ]
  const code = [],
    names = new Map()
  // Never feed a screen derivative to the relief derivatives below. That
  // would depend on undefined higher-order derivatives in GLSL.
  const heightBranch = new Set([plan.at(-1).inputs.height])
  for (let i = plan.length - 1; i >= 0; i--)
    if (heightBranch.has(plan[i].id))
      for (const parent of Object.values(plan[i].inputs)) heightBranch.add(parent)
  if (plan.some(n => n.type === 'noise')) common.push(lattice(wg))
  const local = wg ? 'in.vgLocal' : 'vgLocal',
    eye = wg ? 'eye' : 'eyeDirection',
    normal = wg ? 'n' : 'normalView'
  const uv = wg ? 'in.uv.xy' : 'rawPrimary'
  const define = (key, expr, kind = f) =>
    code.push((wg ? 'let' : kind) + ' ' + key + '=' + expr + ';')
  for (let i = 0; i < plan.length; i++) {
    const { id, inputs, type } = plan[i],
      name = 'vn' + i,
      p = 'vg' + i
    if (wg) define(p, 'vgData[' + i + ']')
    else common.push('uniform vec4 ' + p + ';')
    function input(port, fallback = '0.0') {
      return names.get(inputs[port]) ?? fallback
    }
    const source = input('source'),
      a = input('a'),
      b = input('b'),
      warp = input('warp', '.5')
    let expr
    switch (type) {
      case 'color':
        expr = p + '.rgb'
        break
      case 'value':
        expr = p + '.x'
        break
      case 'noise':
        expr =
          'clamp((vgFbm(' +
          local +
          '*' +
          p +
          '.x+' +
          v +
          '(' +
          p +
          '.w),' +
          p +
          '.y)-.5)*' +
          p +
          '.z+.5,0.0,1.0)'
        break
      case 'wave':
      case 'rings': {
        const base =
          type === 'wave'
            ? local + '.y+' + p + '.y*' + local + '.x'
            : 'length(' + local + '.xz)+' + local + '.y*' + p + '.y'
        expr =
          '.5+.5*sin(6.28318530718*((' +
          base +
          ')*' +
          p +
          '.x+(' +
          warp +
          '-.5)*' +
          p +
          '.z+' +
          p +
          '.w))'
        break
      }
      case 'strata': {
        const t = 'vt' + i
        define(t, '(' + source + '*' + p + '.x+' + p + '.z)*6.28318530718')
        const aa = 'vaa' + i
        define(aa, heightBranch.has(id) ? '1.0' : 'clamp(1.0-fwidth(' + t + ')*.38,0.0,1.0)')
        expr =
          '.5+.5*' +
          aa +
          '*mix(cos(' +
          t +
          '),.58*cos(' +
          t +
          ')+.27*cos(' +
          t +
          '*4.0+2.0)+.15*cos(' +
          t +
          '*8.0),' +
          p +
          '.y)'
        break
      }
      case 'checks': {
        const k = 'vc' + i
        define(k, 'floor(' + uv + '*' + p + '.x)', wg ? 'vec2f' : 'vec2')
        expr = '2.0*fract(.5*(' + k + '.x+' + k + '.y))'
        break
      }
      case 'gradient':
        expr =
          'clamp(.5+(' +
          local +
          '.y*cos(radians(' +
          p +
          '.x))+' +
          local +
          '.x*sin(radians(' +
          p +
          '.x))-' +
          p +
          '.z)*' +
          p +
          '.y,0.0,1.0)'
        break
      case 'edge':
        expr = 'pow(1.0-clamp(dot(' + normal + ',' + eye + '),0.0,1.0),' + p + '.x)'
        break
      case 'invert':
        expr = '1.0-' + source
        break
      case 'contrast':
        expr = 'smoothstep(' + p + '.x-.5*' + p + '.y,' + p + '.x+.5*' + p + '.y,' + source + ')'
        break
      case 'add':
        expr = 'min(' + a + '+' + b + ',1.0)'
        break
      case 'product':
        expr = a + '*' + b
        break
      case 'mix':
        expr =
          'mix(' +
          input('a', v + '(0.0)') +
          ',' +
          input('b', v + '(1.0)') +
          ',' +
          input('mask', p + '.x') +
          ')'
        break
      case 'tint':
        expr = input('color', v + '(1.0)') + '*mix(1.0,' + input('mask', '1.0') + ',' + p + '.x)'
        break
      case 'surface': {
        const rough = wg ? 'rough' : 'roughnessValue',
          metal = wg ? 'metal' : 'metalnessValue'
        if (inputs.color) code.push('albedo*=' + input('color') + ';')
        code.push(
          rough + '*=max(.05,' + input('roughness', p + '.x') + ');',
          metal + '*=' + input('metalness', p + '.y') + ';',
        )
        if (inputs.glow) code.push('emission+=' + input('glow') + '*' + p + '.z;')
        if (inputs.height) {
          const h = input('height')
          define('vgA', 'cross(' + (wg ? 'py' : 'dFdy(worldPoint)') + ',' + normal + ')', v)
          define('vgB', 'cross(' + normal + ',' + (wg ? 'px' : 'dFdx(worldPoint)') + ')', v)
          define('vgDet', 'dot(' + (wg ? 'px' : 'dFdx(worldPoint)') + ',vgA)')
          define(
            'vgSlope',
            '(' +
              (wg ? 'dpdx' : 'dFdx') +
              '(' +
              h +
              ')*vgA' +
              (wg ? '-dpdy' : '+dFdy') +
              '(' +
              h +
              ')*vgB)',
            v,
          )
          code.push(
            normal +
              '=normalize(' +
              normal +
              '-sign(vgDet)*vgSlope*' +
              p +
              '.w/max(abs(vgDet),1e-12));',
          )
        }
        continue
      }
      default:
        throw TypeError('Missing material operation.')
    }
    define(name, expr, materialNodes[type].output === 'color' ? v : f)
    names.set(id, name)
  }
  return { common: common.join('\n'), code: code.join('\n') }
}
