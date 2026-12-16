// Build a file:// preview from the same slide renderer, navigation and dataset.
import { rollup } from 'rollup'
import { nodeResolve } from '@rollup/plugin-node-resolve'
import ts from 'typescript'
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'

const chart = readFileSync('data/infographics.json', 'utf8')
const definitions = readdirSync('data/infographics')
    .filter((file) => /^[a-z][a-z0-9-]{0,63}\.json$/.test(file))
    .map((file) =>
        JSON.parse(readFileSync('data/infographics/' + file, 'utf8')),
    )
const bundle = await rollup({
    input: 'preview',
    plugins: [
        {
            name: 'preview',
            resolveId(id) {
                if (id === 'preview') return id
            },
            load(id) {
                if (id === 'preview')
                    return `
 import * as THREE from 'three'
 import {Group} from '@tweenjs/tween.js'
 import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
 import {networkSlide,lightNetworks} from './src/drawing/educational/networkChart.ts'
 import {philosophySlides} from './src/drawing/educational/philosophy.ts'
 import {compileDefinition} from './src/drawing/infographics/definition.ts'
 import {presentChart} from './src/drawing/infographics/viewer.ts'
 import {presentSlides} from './src/drawing/slideGrid.ts'
 const container=document.querySelector('#c')
 const scene=new THREE.Scene()
 lightNetworks(scene)
 const camera=new THREE.PerspectiveCamera(75,1,.1,1000)
 const renderer=new THREE.WebGLRenderer({antialias:true})
 renderer.setPixelRatio(devicePixelRatio)
 container.append(renderer.domElement)
 const controls=new OrbitControls(camera,renderer.domElement)
 const group=new Group()
 function size(){
 camera.aspect=container.clientWidth/container.clientHeight
 camera.updateProjectionMatrix()
 renderer.setSize(container.clientWidth,container.clientHeight)
 }
 size()
 const philosophy=location.hash==="#philosophy"
 const id=new URLSearchParams(location.search).get('id')
 const viewer=id!==null?presentChart(compileDefinition((${JSON.stringify(definitions)}).find(entry=>entry.id===id),id),scene,{camera,controls,tweenGroup:group}):legacy()
 function legacy(){
 const rows=philosophy?philosophySlides():(${chart}).rows.map(row=>row.map((id,i)=>networkSlide(id,i+1)))
 return presentSlides(scene,rows,camera,controls,group,philosophy?{x:7.6,y:2.65}:undefined)
 }
 window.addEventListener('keydown',viewer.keydown)
 window.addEventListener('resize',()=>{size();viewer.resize()})
 renderer.setAnimationLoop(t=>{group.update(t);renderer.render(scene,camera)})
 `
            },
            transform(code, id) {
                if (id.endsWith('helvetiker_regular.typeface.json'))
                    return 'export default ' + code
                if (id.endsWith('.ts'))
                    return ts.transpileModule(code, {
                        compilerOptions: {
                            target: ts.ScriptTarget.ES2020,
                            module: ts.ModuleKind.ESNext,
                        },
                    }).outputText
            },
        },
        nodeResolve({ extensions: ['.ts', '.js', '.json', '.mjs'] }),
    ],
})
const { output } = await bundle.generate({ format: 'iife' })
const html = readFileSync('infographics.html', 'utf8')
    .replace('<script type="module" src="./dist/main.js"></script>', '')
    .replace(
        '</body>',
        () =>
            '<script>' +
            output[0].code.replaceAll('</script', '<\\/script') +
            '</script></body>',
    )
mkdirSync('dist', { recursive: true })
writeFileSync('dist/infographics.html', html)
await bundle.close()
