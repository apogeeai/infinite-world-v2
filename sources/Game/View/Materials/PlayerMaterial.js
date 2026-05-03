import * as THREE from 'three'

import vertexShader from './shaders/player/vertex.glsl'
import fragmentShader from './shaders/player/fragment.glsl'

export default function PlayerMaterial()
{
    const material = new THREE.ShaderMaterial({
        uniforms:
        {
            uColor: { value: new THREE.Color('#ffffff') },
            uTime: { value: 0 },
            uVelocity: { value: new THREE.Vector3() },
            uSunPosition: { value: new THREE.Vector3() },
            uAlpha: { value: 1.0 }
        },
        vertexShader: vertexShader,
        fragmentShader: fragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
    })

    return material
}
