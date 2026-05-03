import * as THREE from 'three'

import Game from '@/Game.js'
import View from '@/View/View.js'
import Debug from '@/Debug/Debug.js'
import State from '@/State/State.js'
import PlayerMaterial from './Materials/PlayerMaterial.js'

export default class Player
{
    constructor()
    {
        this.game = Game.getInstance()
        this.state = State.getInstance()
        this.view = View.getInstance()
        this.debug = Debug.getInstance()

        this.scene = this.view.scene

        this.particleCount = 80
        this.leafCount = 6
        this.radius = 1.2

        this.setGroup()
        this.setSpirit()
        this.setParticles()
        this.setLeaves()
        this.setDebug()
    }

    setGroup()
    {
        this.group = new THREE.Group()
        this.scene.add(this.group)
    }

    setSpirit()
    {
        // Soft glowing core (the breeze body)
        this.spirit = new THREE.Mesh(
            new THREE.SphereGeometry(this.radius, 24, 16),
            new PlayerMaterial()
        )
        this.spirit.material.uniforms.uColor.value = new THREE.Color('#bff5e0')
        this.spirit.material.uniforms.uTime.value = 0
        this.spirit.material.uniforms.uVelocity.value = new THREE.Vector3()
        this.spirit.material.uniforms.uSunPosition.value = new THREE.Vector3(-0.5, -0.5, -0.5)
        this.spirit.position.y = 1.0
        this.group.add(this.spirit)
    }

    setParticles()
    {
        // Floating ribbon / pollen particles that swirl around the spirit
        const positions = new Float32Array(this.particleCount * 3)
        const seeds = new Float32Array(this.particleCount)

        for(let i = 0; i < this.particleCount; i++)
        {
            const angle = (i / this.particleCount) * Math.PI * 2
            positions[i * 3 + 0] = Math.cos(angle) * this.radius
            positions[i * 3 + 1] = 1.0
            positions[i * 3 + 2] = Math.sin(angle) * this.radius
            seeds[i] = Math.random() * 100
        }

        this.particleGeometry = new THREE.BufferGeometry()
        this.particleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
        this.particleGeometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1))

        this.particleMaterial = new THREE.PointsMaterial({
            color: 0xeafff4,
            size: 0.18,
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            sizeAttenuation: true
        })

        this.particles = new THREE.Points(this.particleGeometry, this.particleMaterial)
        this.group.add(this.particles)
    }

    setLeaves()
    {
        // Small leaf-like quads orbiting the spirit
        this.leaves = new THREE.Group()
        const leafGeo = new THREE.PlaneGeometry(0.22, 0.32)
        const leafMat = new THREE.MeshBasicMaterial({
            color: 0x8fe3a0,
            transparent: true,
            opacity: 0.85,
            side: THREE.DoubleSide,
            depthWrite: false
        })

        this.leafData = []
        for(let i = 0; i < this.leafCount; i++)
        {
            const leaf = new THREE.Mesh(leafGeo, leafMat.clone())
            leaf.material.color.offsetHSL((Math.random() - 0.5) * 0.1, 0, (Math.random() - 0.5) * 0.1)
            this.leaves.add(leaf)
            this.leafData.push({
                phase: Math.random() * Math.PI * 2,
                speed: 0.6 + Math.random() * 0.6,
                radius: this.radius * (1.1 + Math.random() * 0.4),
                heightPhase: Math.random() * Math.PI * 2
            })
        }
        this.group.add(this.leaves)
    }

    setDebug()
    {
        if(!this.debug.active)
            return

        const playerFolder = this.debug.ui.getFolder('view/player')
        playerFolder.addColor(this.spirit.material.uniforms.uColor, 'value')
    }


    update()
    {
        const playerState = this.state.player
        const sunState = this.state.sun
        const time = this.state.time.elapsed

        this.group.position.set(
            playerState.position.current[0],
            playerState.position.current[1],
            playerState.position.current[2]
        )

        // Spirit core
        this.spirit.material.uniforms.uTime.value = time
        this.spirit.material.uniforms.uSunPosition.value.set(sunState.position.x, sunState.position.y, sunState.position.z)
        this.spirit.material.uniforms.uVelocity.value.set(
            playerState.position.delta[0],
            playerState.position.delta[1],
            playerState.position.delta[2]
        )

        // Gentle hover + sway driven by movement
        const sway = Math.min(playerState.speed * 4.0, 0.6)
        this.spirit.position.y = 1.0 + Math.sin(time * 1.4) * 0.12
        this.spirit.rotation.y = time * 0.6
        this.spirit.scale.setScalar(1.0 + Math.sin(time * 2.0) * 0.04 + sway * 0.15)

        // Particles swirl around the spirit
        const positions = this.particleGeometry.attributes.position.array
        const seeds = this.particleGeometry.attributes.aSeed.array
        for(let i = 0; i < this.particleCount; i++)
        {
            const s = seeds[i]
            const t = time * (0.6 + (s % 1.0) * 0.8) + s
            const r = this.radius * (0.7 + Math.sin(t * 1.3 + s) * 0.4)
            const yBob = 0.6 + Math.sin(t * 0.9 + s * 0.5) * 0.6
            positions[i * 3 + 0] = Math.cos(t) * r
            positions[i * 3 + 1] = yBob
            positions[i * 3 + 2] = Math.sin(t) * r
        }
        this.particleGeometry.attributes.position.needsUpdate = true

        // Leaves orbit
        for(let i = 0; i < this.leafCount; i++)
        {
            const d = this.leafData[i]
            const angle = d.phase + time * d.speed
            const leaf = this.leaves.children[i]
            leaf.position.set(
                Math.cos(angle) * d.radius,
                1.0 + Math.sin(time * 1.1 + d.heightPhase) * 0.4,
                Math.sin(angle) * d.radius
            )
            leaf.rotation.set(time * 0.8 + d.phase, angle + Math.PI * 0.5, Math.sin(time + d.phase) * 0.4)
        }

        // Face movement direction
        this.group.rotation.y = playerState.rotation
    }
}
