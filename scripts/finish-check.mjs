// scripts/finish-check.mjs
// Run node scripts/finish-check.mjs from the repository root. Test the
// complete final pass on depth steps from close to distant in WebGL 2.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chromium} from 'playwright-core'
import {contactInk} from '../src/render/touch.js'
import {edgeActor} from '../src/player/edge.js'

const fragment = name => readFileSync('src/render/'+name+'.frag','utf8')
const shader = fragment('finish').replace('/* actor */',edgeActor)
  .replace('/* contact */',contactInk).replace('/* water */',fragment('puddles'))
  .replace('/* gesture */',fragment('gesture'))
assert.ok(shader.includes('if(z<120.){'))
const browser = await chromium.launch({channel:process.env.CHROME ? undefined : 'chrome',
  executablePath:process.env.CHROME,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try {
  const page = await browser.newPage()
  const results = await page.evaluate(source=>{
    const canvas = document.createElement('canvas')
    const w = canvas.width = 256, h = canvas.height = 128
    const gl = canvas.getContext('webgl2')
    if (!gl) throw Error('WebGL 2 unavailable')
    function compile(type,body) {
      const stage = gl.createShader(type)
      gl.shaderSource(stage,'#version 300 es\nprecision highp float;\n'+body)
      gl.compileShader(stage)
      if (!gl.getShaderParameter(stage,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(stage))
      return stage
    }
    const vertex = compile(gl.VERTEX_SHADER,`out vec2 point;
      void main(){
        point=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
        gl_Position=vec4(point*2.-1.,0.,1.);
      }`)
    const rgba = new Uint8Array(w*h*4), depths = new Float32Array(w*h)
    const near = .1, far = 7800
    const steps = [2,5,15,25,50,91,93,115,119.9,120,120.1,150,300,600,1800,4000]
    for (let i=0;i<w*h;i++) rgba.set([i%233,i%173,119,i%7===0?0:255],4*i)
    function texture(unit,format,channel,type,values) {
      gl.activeTexture(gl.TEXTURE0+unit)
      gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
      gl.texImage2D(gl.TEXTURE_2D,0,format,w,h,0,channel,type,values)
    }
    texture(0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,rgba)
    function render(reversed,skip) {
      const program = gl.createProgram()
      gl.attachShader(program,vertex)
      const defines = '#define varying in\n#define texture2D texture\nout vec4 result;\n#define gl_FragColor result\n'
      gl.attachShader(program,compile(gl.FRAGMENT_SHADER,defines+
        (reversed?'#define USE_REVERSED_DEPTH_BUFFER\n':'')+
        (skip?source:source.replace('if(z<120.){','{'))))
      gl.linkProgram(program)
      if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
      gl.useProgram(program)
      const uniform = key=>gl.getUniformLocation(program,key)
      gl.uniform1i(uniform('depths'),1)
      gl.uniform1f(uniform('nearZ'),near)
      gl.uniform1f(uniform('farZ'),far)
      gl.uniform1f(uniform('paint'),1)
      gl.uniform1f(uniform('focus'),6)
      gl.uniform4f(uniform('press'),1,1,1,1)
      gl.uniform3f(uniform('sunRay'),.26,.225,-.94)
      gl.uniform2f(uniform('stepSize'),1/w,1/h)
      gl.uniformMatrix4fv(uniform('invProj'),false,[1,0,0,0,0,1,0,0,0,0,1,0,0,0,-1,1])
      gl.drawArrays(gl.TRIANGLES,0,3)
      const bytes = new Uint8Array(w*h*4)
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes)
      if (gl.getError()!==gl.NO_ERROR) throw Error('Draw failed')
      return bytes
    }
    return [false,true].map(reversed=>{
      for (let i=0;i<w*h;i++) {
        const z = steps[((i%w>>3)+(i/w>>3))%steps.length]
        const d = (near*far/z-near)/(far-near)
        depths[i] = reversed ? d : 1-d
      }
      texture(1,gl.R32F,gl.RED,gl.FLOAT,depths)
      const all = render(reversed,false), culled = render(reversed,true)
      return {reversed,pixels:w*h,levels:new Set(all).size,changedBytes:all.filter((v,i)=>culled[i]!==v).length}
    })
  },shader)
  console.log(results)
  for (const check of results) {
    assert.ok(check.levels>50)
    assert.equal(check.changedBytes,0)
  }
} finally {
  await browser.close()
}
