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

        // Whimsical, floats well above the grass
        this.hoverHeight = 3.6
        this.radius = 1.4
        this.particleCount = 220
        this.leafCount = 14
        this.sparkleCount = 60
        this.trailLength = 80

        this.setGroup()
        this.setSpirit()
        this.setParticles()
        this.setSparkles()
        this.setLeaves()
        this.setTrail()
        this.setDebug()
    }

    setGroup()
    {
        // Local group follows player position; trail lives on world group
        this.group = new THREE.Group()
        this.scene.add(this.group)
        this.worldGroup = new THREE.Group()
        this.scene.add(this.worldGroup)
    }

    setSpirit()
    {
        this.spirit = new THREE.Mesh(
            new THREE.SphereGeometry(this.radius, 32, 24),
            new PlayerMaterial()
        )
        this.spirit.material.uniforms.uColor.value = new THREE.Color('#cdf6ff')
        this.spirit.position.y = this.hoverHeight
        this.group.add(this.spirit)

        // Soft outer halo (bigger, very transparent)
        this.halo = new THREE.Mesh(
            new THREE.SphereGeometry(this.radius * 1.9, 24, 16),
            new PlayerMaterial()
        )
        this.halo.material.uniforms.uColor.value = new THREE.Color('#ffd6f5')
        this.halo.material.uniforms.uAlpha = { value: 0.25 }
        this.halo.position.y = this.hoverHeight
        this.group.add(this.halo)
    }

    setParticles()
    {
        const positions = new Float32Array(this.particleCount * 3)
        const seeds = new Float32Array(this.particleCount)
        const colors = new Float32Array(this.particleCount * 3)
        const palette = [
            new THREE.Color('#bff5e0'),
            new THREE.Color('#ffd6f5'),
            new THREE.Color('#cdf6ff'),
            new THREE.Color('#fff3b0'),
            new THREE.Color('#d4baff')
        ]

        for(let i = 0; i < this.particleCount; i++)
        {
            positions[i * 3 + 0] = 0
            positions[i * 3 + 1] = this.hoverHeight
            positions[i * 3 + 2] = 0
            seeds[i] = Math.random() * 100
            const c = palette[Math.floor(Math.random() * palette.length)]
            colors[i * 3 + 0] = c.r
            colors[i * 3 + 1] = c.g
            colors[i * 3 + 2] = c.b
        }

        this.particleGeometry = new THREE.BufferGeometry()
        this.particleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
        this.particleGeometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1))
        this.particleGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))

        this.particleMaterial = new THREE.PointsMaterial({
            size: 0.22,
            transparent: true,
            opacity: 0.9,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            vertexColors: true,
            sizeAttenuation: true
        })

        this.particles = new THREE.Points(this.particleGeometry, this.particleMaterial)
        this.group.add(this.particles)
    }

    setSparkles()
    {
        // Tiny bright sparkles that twinkle in/out
        const positions = new Float32Array(this.sparkleCount * 3)
        const seeds = new Float32Array(this.sparkleCount)
        for(let i = 0; i < this.sparkleCount; i++)
        {
            positions[i * 3 + 0] = 0
            positions[i * 3 + 1] = this.hoverHeight
            positions[i * 3 + 2] = 0
            seeds[i] = Math.random() * 100
        }
        this.sparkleGeometry = new THREE.BufferGeometry()
        this.sparkleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
        this.sparkleGeometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1))
        this.sparkleMaterial = new THREE.PointsMaterial({
            color: 0xffffff,
            size: 0.12,
            transparent: true,
            opacity: 1.0,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            sizeAttenuation: true
        })
        this.sparkles = new THREE.Points(this.sparkleGeometry, this.sparkleMaterial)
        this.group.add(this.sparkles)
    }

    setLeaves()
    {
        this.leaves = new THREE.Group()
        const leafGeo = new THREE.PlaneGeometry(0.28, 0.42)
        const leafColors = ['#8fe3a0', '#a8d65b', '#ffd166', '#f4978e', '#c8b6ff']

        this.leafData = []
        for(let i = 0; i < this.leafCount; i++)
        {
            const mat = new THREE.MeshBasicMaterial({
                color: leafColors[i % leafColors.length],
                transparent: true,
                opacity: 0.9,
                side: THREE.DoubleSide,
                depthWrite: false
            })
            const leaf = new THREE.Mesh(leafGeo, mat)
            this.leaves.add(leaf)
            this.leafData.push({
                phase: Math.random() * Math.PI * 2,
                speed: 0.4 + Math.random() * 0.9,
                radius: this.radius * (1.3 + Math.random() * 1.0),
                heightPhase: Math.random() * Math.PI * 2,
                heightAmp: 0.5 + Math.random() * 0.8,
                spinAxis: new THREE.Vector3(Math.random(), Math.random(), Math.random()).normalize()
            })
        }
        this.group.add(this.leaves)
    }

    setTrail()
    {
        // Ribbon trail built from a triangle strip of recent positions.
        // Two vertices per sample (top/bottom of the ribbon).
        this.trailPositions = []  // array of THREE.Vector3 (recent spirit world positions)
        for(let i = 0; i < this.trailLength; i++)
            this.trailPositions.push(new THREE.Vector3())

        const verts = new Float32Array(this.trailLength * 2 * 3)
        const colors = new Float32Array(this.trailLength * 2 * 3)
        const indices = []
        for(let i = 0; i < this.trailLength - 1; i++)
        {
            const a = i * 2
            const b = i * 2 + 1
            const c = (i + 1) * 2
            const d = (i + 1) * 2 + 1
            indices.push(a, b, c, b, d, c)
        }

        this.trailGeometry = new THREE.BufferGeometry()
        this.trailGeometry.setAttribute('position', new THREE.BufferAttribute(verts, 3))
        this.trailGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
        this.trailGeometry.setIndex(indices)

        this.trailMaterial = new THREE.MeshBasicMaterial({
            vertexColors: true,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending
        })

        this.trail = new THREE.Mesh(this.trailGeometry, this.trailMaterial)
        this.trail.frustumCulled = false
        this.worldGroup.add(this.trail)

        this._trailColorA = new THREE.Color('#ffd6f5')
        this._trailColorB = new THREE.Color('#bff5e0')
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
        const px = playerState.position.current[0]
        const py = playerState.position.current[1]
        const pz = playerState.position.current[2]

        this.group.position.set(px, py, pz)
        this.group.rotation.y = playerState.rotation

        // Spirit core
        const sway = Math.min(playerState.speed * 4.0, 1.0)
        this.spirit.material.uniforms.uTime.value = time
        this.spirit.material.uniforms.uSunPosition.value.set(sunState.position.x, sunState.position.y, sunState.position.z)
        this.spirit.material.uniforms.uVelocity.value.set(
            playerState.position.delta[0],
            playerState.position.delta[1],
            playerState.position.delta[2]
        )
        this.spirit.position.y = this.hoverHeight + Math.sin(time * 1.4) * 0.35
        this.spirit.rotation.y = time * 0.6
        this.spirit.scale.setScalar(1.0 + Math.sin(time * 2.0) * 0.06 + sway * 0.2)

        // Halo: bigger, slower, opposite spin
        this.halo.material.uniforms.uTime.value = time * 0.4
        this.halo.material.uniforms.uVelocity.value.copy(this.spirit.material.uniforms.uVelocity.value)
        this.halo.material.uniforms.uSunPosition.value.copy(this.spirit.material.uniforms.uSunPosition.value)
        this.halo.position.y = this.hoverHeight + Math.cos(time * 0.9) * 0.5
        this.halo.rotation.y = -time * 0.3
        this.halo.scale.setScalar(1.0 + Math.sin(time * 0.7) * 0.08)

        // Whimsical particles — more chaotic, larger range
        const positions = this.particleGeometry.attributes.position.array
        const seeds = this.particleGeometry.attributes.aSeed.array
        for(let i = 0; i < this.particleCount; i++)
        {
            const s = seeds[i]
            const t = time * (0.5 + (s % 1.0) * 1.2) + s
            const r = this.radius * (0.6 + Math.sin(t * 1.1 + s) * 0.7 + Math.cos(t * 0.4 + s * 0.3) * 0.6)
            const yBob = this.hoverHeight + Math.sin(t * 1.3 + s * 0.7) * 1.6 + Math.cos(t * 0.6) * 0.3
            const angle = t + Math.sin(t * 0.5 + s) * 1.2
            positions[i * 3 + 0] = Math.cos(angle) * r + Math.sin(t * 2.0 + s) * 0.3
            positions[i * 3 + 1] = yBob
            positions[i * 3 + 2] = Math.sin(angle) * r + Math.cos(t * 2.0 + s) * 0.3
        }
        this.particleGeometry.attributes.position.needsUpdate = true

        // Sparkles — tiny burst points that twinkle
        const spPos = this.sparkleGeometry.attributes.position.array
        const spSeeds = this.sparkleGeometry.attributes.aSeed.array
        for(let i = 0; i < this.sparkleCount; i++)
        {
            const s = spSeeds[i]
            const t = time * 1.6 + s
            const r = this.radius * (1.4 + Math.sin(t * 0.8 + s) * 0.8)
            spPos[i * 3 + 0] = Math.cos(t * 1.3 + s) * r
            spPos[i * 3 + 1] = this.hoverHeight + Math.sin(t * 1.7 + s * 0.4) * 1.6
            spPos[i * 3 + 2] = Math.sin(t * 1.3 + s) * r
        }
        this.sparkleGeometry.attributes.position.needsUpdate = true
        // Twinkle opacity
        this.sparkleMaterial.opacity = 0.6 + Math.sin(time * 4.0) * 0.4

        // Leaves — orbit & tumble whimsically
        for(let i = 0; i < this.leafCount; i++)
        {
            const d = this.leafData[i]
            const angle = d.phase + time * d.speed
            const leaf = this.leaves.children[i]
            leaf.position.set(
                Math.cos(angle) * d.radius,
                this.hoverHeight + Math.sin(time * 1.1 + d.heightPhase) * d.heightAmp,
                Math.sin(angle) * d.radius
            )
            leaf.rotation.set(
                time * 1.2 * d.spinAxis.x + d.phase,
                angle + Math.PI * 0.5 + time * d.spinAxis.y,
                Math.sin(time + d.phase) * 0.6 + time * 0.4 * d.spinAxis.z
            )
        }

        // ----- Trail -----
        // Shift sample buffer (oldest -> newest)
        for(let i = this.trailPositions.length - 1; i > 0; i--)
            this.trailPositions[i].copy(this.trailPositions[i - 1])
        this.trailPositions[0].set(px, py + this.hoverHeight + Math.sin(time * 1.4) * 0.35, pz)

        // Build ribbon vertices: for each sample compute a perpendicular offset
        // in the XZ plane (camera-facing-ish) so the ribbon has width.
        const trailVerts = this.trailGeometry.attributes.position.array
        const trailCols = this.trailGeometry.attributes.color.array
        const baseWidth = 0.55
        for(let i = 0; i < this.trailPositions.length; i++)
        {
            const p = this.trailPositions[i]
            const next = this.trailPositions[Math.max(0, i - 1)]
            const prev = this.trailPositions[Math.min(this.trailPositions.length - 1, i + 1)]
            // Tangent along trail (XZ)
            const tx = next.x - prev.x
            const tz = next.z - prev.z
            const tlen = Math.hypot(tx, tz) || 1
            // Perpendicular in XZ
            const nx = -tz / tlen
            const nz = tx / tlen
            // Width tapers from head -> tail, with gentle wave
            const ageT = i / (this.trailPositions.length - 1)
            const width = baseWidth * (1.0 - ageT) * (1.0 + Math.sin(time * 3.0 + i * 0.4) * 0.25)
            // Vertical offset wiggle so it looks airy
            const yWiggle = Math.sin(time * 2.0 + i * 0.5) * 0.15

            const a = i * 2
            const b = i * 2 + 1
            trailVerts[a * 3 + 0] = p.x + nx * width
            trailVerts[a * 3 + 1] = p.y + width * 0.6 + yWiggle
            trailVerts[a * 3 + 2] = p.z + nz * width
            trailVerts[b * 3 + 0] = p.x - nx * width
            trailVerts[b * 3 + 1] = p.y - width * 0.6 + yWiggle
            trailVerts[b * 3 + 2] = p.z - nz * width

            // Color fades along the trail and shifts hue
            const mixT = ageT
            const r = this._trailColorA.r * (1 - mixT) + this._trailColorB.r * mixT
            const g = this._trailColorA.g * (1 - mixT) + this._trailColorB.g * mixT
            const bcol = this._trailColorA.b * (1 - mixT) + this._trailColorB.b * mixT
            const fade = 1.0 - ageT
            trailCols[a * 3 + 0] = r * fade
            trailCols[a * 3 + 1] = g * fade
            trailCols[a * 3 + 2] = bcol * fade
            trailCols[b * 3 + 0] = r * fade * 0.7
            trailCols[b * 3 + 1] = g * fade * 0.7
            trailCols[b * 3 + 2] = bcol * fade * 0.7
        }
        this.trailGeometry.attributes.position.needsUpdate = true
        this.trailGeometry.attributes.color.needsUpdate = true
    }
}
