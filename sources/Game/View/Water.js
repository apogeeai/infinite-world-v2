import * as THREE from 'three'

import View from '@/View/View.js'
import State from '@/State/State.js'

const WATER_VERTEX = /* glsl */`
    varying vec2 vUv;
    void main()
    {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
`

const WATER_FRAGMENT = /* glsl */`
    uniform float uTime;
    uniform vec3 uColorDeep;
    uniform vec3 uColorShallow;
    varying vec2 vUv;

    void main()
    {
        // Two interfering wave fields create a calm shimmer
        float w1 = sin(vUv.x * 220.0 + uTime * 0.6) * 0.5 + 0.5;
        float w2 = sin(vUv.y * 260.0 - uTime * 0.5 + vUv.x * 30.0) * 0.5 + 0.5;
        float shimmer = pow(w1 * w2, 6.0);
        vec3 color = mix(uColorDeep, uColorShallow, 0.45 + shimmer * 0.55);
        // Soft sparkle highlights
        color += vec3(1.0) * pow(shimmer, 3.0) * 0.35;
        gl_FragColor = vec4(color, 0.85);
    }
`

export default class Water
{
    constructor()
    {
        this.view = View.getInstance()
        this.state = State.getInstance()
        this.scene = this.view.scene

        this.material = new THREE.ShaderMaterial({
            uniforms:
            {
                uTime:         { value: 0 },
                uColorDeep:    { value: new THREE.Color('#1f6fae') },
                uColorShallow: { value: new THREE.Color('#7fdfff') }
            },
            vertexShader: WATER_VERTEX,
            fragmentShader: WATER_FRAGMENT,
            transparent: true,
            depthWrite: false
        })

        this.mesh = new THREE.Mesh(
            new THREE.PlaneGeometry(2000, 2000),
            this.material
        )
        this.mesh.geometry.rotateX(-Math.PI * 0.5)
        this.mesh.renderOrder = -1
        this.scene.add(this.mesh)

        // Sit below most terrain so it only peeks through deep valleys
        this.seaLevel = -2.5
    }

    update()
    {
        const playerState = this.state.player
        this.mesh.position.set(
            playerState.position.current[0],
            this.seaLevel,
            playerState.position.current[2]
        )
        this.material.uniforms.uTime.value = this.state.time.elapsed
    }
}
