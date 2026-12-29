import * as THREE from 'three'
import SpriteText from 'three-spritetext'
import ForceGraph3D, { ForceGraph3DInstance } from '3d-force-graph'
import { ThreeJSDrawing } from '../types'
import { mountLegend } from './reusables/legend'

function drawForce3dGraph(
    scene: THREE.Scene,
    data: any,
    threejsDrawing: ThreeJSDrawing & {
        data: { _forceGraphInstance: ExtendedForceGraphInstance | null }
    },
) {
    const { renderer, camera, controls } = threejsDrawing.data

    const dataSrc = threejsDrawing.data.dataSrc
    const dagMode =
        typeof dataSrc === 'string' &&
        threejsDrawing.dataSources[dataSrc] &&
        threejsDrawing.dataSources[dataSrc].specialOptions.dagMode
    console.log('dagMode', dagMode)

    if (threejsDrawing.data._forceGraphInstance) {
        console.warn('ForceGraph already initialized')
        return
    }

    // TODO: Cannot get this way to work yet...
    //const canvas = renderer.domElement;

    const canvas = document.getElementById('3d-graph')
    console.log('canvas', canvas)

    if (!canvas) {
        console.error("Canvas element with id '3d-graph' not found.")
        return
    }

    // TODO: Cannot get this way to work yet...
    //    const Graph = new ForceGraph3D({
    //        scene,
    //        camera,
    //        renderer,
    //        controls,
    //        //extraRenderers: [css2DRenderer],
    //        controlType: 'none'
    //    })(canvas);

    const Graph = new ForceGraph3D(canvas)

    if (dagMode === true) {
        // --- enable tree layout ---------------
        Graph.dagMode('td') // 'td' = top → down
            .dagLevelDistance(40) // pixels between layers (tweak to taste)
            .onDagError(() => false) // ignore cycles instead of throwing
        // --------------------------------------
    }

    Graph.graphData(data)
        .nodeLabel((node: any) => node.tooltip ?? String(node.id))
        .nodeAutoColorBy('group')
        .nodeThreeObject((node: any) => {
            // Example: create text labels via three-spritetext
            const sprite = new SpriteText(node.name)
            sprite.material.depthWrite = false // transparent backgrounds
            sprite.color = node.color || 'red'
            sprite.textHeight = 8
            return sprite
        })
        .linkThreeObjectExtend(true)

    mountLegend(data.options?.legend)

    // A label on every link is unreadable in larger graphs, so data can opt out
    // with "options": { "linkLabels": false }.
    if (data.options?.linkLabels !== false) {
        Graph.linkThreeObject((link: any) => {
            // If you want custom link labels as well
            //const sprite = new SpriteText(`${link.source.id} > ${link.target.id}`);
            const sprite = new SpriteText(
                `${link.source} --${link.relation}--> ${link.target}`,
            )
            sprite.color = 'lightgrey'
            sprite.textHeight = 1.5
            return sprite
        }).linkPositionUpdate(
            (
                sprite,
                {
                    start,
                    end,
                }: {
                    start: { x: number; y: number; z: number }
                    end: { x: number; y: number; z: number }
                },
            ) => {
                // Move link labels to the midpoint
                const middlePos = {
                    x: start.x + (end.x - start.x) / 2,
                    y: start.y + (end.y - start.y) / 2,
                    z: start.z + (end.z - start.z) / 2,
                }
                ;(sprite as SpriteText).position.set(
                    middlePos.x,
                    middlePos.y,
                    middlePos.z,
                )
            },
        )
    }

    // Adjust the force layout (spread nodes a bit)
    const chargeForce = Graph.d3Force('charge')
    if (chargeForce) {
        chargeForce.strength(-120)
    }

    // Store this ForceGraph instance if you need it later:
    threejsDrawing.data._forceGraphInstance = Graph
}

type NodeObject = {
    id: string
    name: string
    group: string
    color?: string
}

type LinkObject<T> = {
    source: T | string // can be a node object or an id
    target: T | string // can be a node object or an id
    relation?: string // optional relation label
}

type ExtendedForceGraphInstance = ForceGraph3DInstance<
    NodeObject,
    LinkObject<NodeObject>
> & {
    tickFrame: () => void
}

const force3dDrawing = {
    sceneElements: [],
    drawFuncs: [
        { func: drawForce3dGraph, dataSrc: 'force3d', dataType: 'json' },
    ],
    dataSources: {
        math: {
            specialOptions: { dagMode: true },
        },
    },
    eventListeners: null,
    animationCallback: (
        renderer: THREE.WebGLRenderer,
        timestamp: number,
        threejsDrawing: ThreeJSDrawing,
        camera: THREE.Camera,
    ) => {
        if (!threejsDrawing.data._forceGraphInstance) {
            console.warn('No ForceGraph3D instance found.')
            return
        }
        if (
            threejsDrawing.data._forceGraphInstance &&
            (
                threejsDrawing.data
                    ._forceGraphInstance as ExtendedForceGraphInstance
            ).tickFrame
        ) {
            ;(
                threejsDrawing.data
                    ._forceGraphInstance as ExtendedForceGraphInstance
            ).tickFrame()
        }
    },
    data: {
        _forceGraphInstance: null as ExtendedForceGraphInstance | null,
    },
    sceneConfig: {
        isForceGraph: true,
        controller: 'none',
    },
}

export { force3dDrawing }
