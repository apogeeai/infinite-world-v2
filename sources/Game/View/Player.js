import * as THREE from 'three'

import Game from '@/Game.js'
import View from '@/View/View.js'
import Debug from '@/Debug/Debug.js'
import State from '@/State/State.js'
import PlayerMaterial from './Materials/PlayerMaterial.js'

const PALETTE = {
    breezeCore: '#B9F8FF',
    breezeTrail: '#DFFFFA',
    sparkle: '#FFFFFF'
}

export default class Player
{
    constructor()
    {
        this.game = Game.getInstance()
        this.state = State.getInstance()
        this.view = View.getInstance()
        this.debug = Debug.getInstance()

        this.scene = this.view.scene

        this.hoverHeight = 2.4
        this.radius = 0.9
        this.trailLength = 45
        this.sparkleCount = 50

        this.setGroup()
        this.setSpirit()
        this.setSparkles()
        this.setTrail()
        this.setDebug()
    }

    setGroup()
    {
        // Local group follows player
        this.group = new THREE.Group()
        this.scene.add(this.group)
        // World-space container for the trail (so it doesn't follow rotation)
        this.worldGroup = new THREE.Group()
        this.scene.add(this.worldGroup)
    }

    setSpirit()
    {
        // Transparent cyan swirl
        this.spirit = new THREE.Mesh(
            new THREE.SphereGeometry(this.radius, 24, 16),
            new PlayerMaterial()
        )
        this.spirit.material.uniforms.uColor.value = new THREE.Color(PALETTE.breezeCore)
        this.spirit.position.y = this.hoverHeight
        this.group.add(this.spirit)
    }

    setSparkles()
    {
        // Tiny twinkling sparkles around the breeze
        const positions = new Float32Array(this.sparkleCount * 3)
        const seeds = new Float32Array(this.sparkleCount)
        const lives = new Float32Array(this.sparkleCount)
        for(let i = 0; i < this.sparkleCount; i++)
        {
            positions[i * 3 + 1] = this.hoverHeight
            seeds[i] = Math.random() * 100
            lives[i] = Math.random()
        }
        this.sparkleGeometry = new THREE.BufferGeometry()
        this.sparkleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
        this.sparkleGeometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1))
        this._sparkleLives = lives

        this.sparkleMaterial = new THREE.PointsMaterial({
            color: new THREE.Color(PALETTE.sparkle),
            size: 0.18,
            transparent: true,
            opacity: 0.95,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            sizeAttenuation: true
        })
        this.sparkles = new THREE.Points(this.sparkleGeometry, this.sparkleMaterial)
        this.group.add(this.sparkles)
    }

    setTrail()
    {
        // White sparkle trail = a Line through recent positions
        this.trailPositions = []
        for(let i = 0; i < this.trailLength; i++)
            this.trailPositions.push(new THREE.Vector3())

        const verts = new Float32Array(this.trailLength * 3)
        const colors = new Float32Array(this.trailLength * 3)
        this.trailGeometry = new THREE.BufferGeometry()
        this.trailGeometry.setAttribute('position', new THREE.BufferAttribute(verts, 3))
        this.trailGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))

        this.trailMaterial = new THREE.LineBasicMaterial({
            vertexColors: true,
            transparent: true,
            opacity: 0.6,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            linewidth: 2
        })
        this.trail = new THREE.Line(this.trailGeometry, this.trailMaterial)
        this.trail.frustumCulled = false
        this.worldGroup.add(this.trail)

        // Trailing sparkle dots that ride the path
        const tcount = this.trailLength
        const tPos = new Float32Array(tcount * 3)
        const tCol = new Float32Array(tcount * 3)
        this.trailDotGeometry = new THREE.BufferGeometry()
        this.trailDotGeometry.setAttribute('position', new THREE.BufferAttribute(tPos, 3))
        this.trailDotGeometry.setAttribute('color', new THREE.BufferAttribute(tCol, 3))
        this.trailDotMaterial = new THREE.PointsMaterial({
            vertexColors: true,
            size: 0.16,
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            sizeAttenuation: true
        })
        this.trailDots = new THREE.Points(this.trailDotGeometry, this.trailDotMaterial)
        this.trailDots.frustumCulled = false
        this.worldGroup.add(this.trailDots)

        this._trailColor = new THREE.Color(PALETTE.breezeTrail)
        this._sparkleColor = new THREE.Color(PALETTE.sparkle)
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
        const delta = this.state.time.delta
        const px = playerState.position.current[0]
        const py = playerState.position.current[1]
        const pz = playerState.position.current[2]

        this.group.position.set(px, py, pz)
        this.group.rotation.y = playerState.rotation

        // Spirit core
        this.spirit.material.uniforms.uTime.value = time
        this.spirit.material.uniforms.uSunPosition.value.set(sunState.position.x, sunState.position.y, sunState.position.z)
        this.spirit.material.uniforms.uVelocity.value.set(
            playerState.position.delta[0],
            playerState.position.delta[1],
            playerState.position.delta[2]
        )
        const sway = Math.min(playerState.speed * 4.0, 0.6)
        this.spirit.position.y = this.hoverHeight + Math.sin(time * 1.6) * 0.18
        this.spirit.rotation.y = time * 0.7
        this.spirit.scale.setScalar(1.0 + Math.sin(time * 2.2) * 0.05 + sway * 0.15)

        // Sparkles — swirling, twinkling, occasionally re-spawning around the breeze
        const spPos = this.sparkleGeometry.attributes.position.array
        const spSeeds = this.sparkleGeometry.attributes.aSeed.array
        for(let i = 0; i < this.sparkleCount; i++)
        {
            this._sparkleLives[i] += delta * (0.6 + (spSeeds[i] % 1.0) * 0.8)
            if(this._sparkleLives[i] > 1.0) this._sparkleLives[i] = 0
            const s = spSeeds[i]
            const t = time * 1.2 + s
            const swirl = Math.sin(t * 3.0 + s) * 0.6
            spPos[i * 3 + 0] = swirl + Math.cos(t) * 0.4
            spPos[i * 3 + 1] = this.hoverHeight + Math.sin(t * 2.0) * 0.45
            spPos[i * 3 + 2] = Math.cos(t * 1.5 + s) * 0.6
        }
        this.sparkleGeometry.attributes.position.needsUpdate = true

        // ----- Trail -----
        for(let i = this.trailPositions.length - 1; i > 0; i--)
            this.trailPositions[i].copy(this.trailPositions[i - 1])
        this.trailPositions[0].set(px, py + this.hoverHeight + Math.sin(time * 1.6) * 0.18, pz)

        const verts = this.trailGeometry.attributes.position.array
        const cols = this.trailGeometry.attributes.color.array
        const dotPos = this.trailDotGeometry.attributes.position.array
        const dotCol = this.trailDotGeometry.attributes.color.array
        for(let i = 0; i < this.trailPositions.length; i++)
        {
            const p = this.trailPositions[i]
            const ageT = i / (this.trailPositions.length - 1)
            const fade = 1.0 - ageT

            // Slight wiggle so the trail feels airy
            const wiggle = Math.sin(time * 3.0 + i * 0.5) * 0.08

            verts[i * 3 + 0] = p.x
            verts[i * 3 + 1] = p.y + wiggle
            verts[i * 3 + 2] = p.z

            // Colors fade from sparkle white -> trail aqua
            const r = this._sparkleColor.r * fade + this._trailColor.r * ageT * fade
            const g = this._sparkleColor.g * fade + this._trailColor.g * ageT * fade
            const b = this._sparkleColor.b * fade + this._trailColor.b * ageT * fade
            cols[i * 3 + 0] = r
            cols[i * 3 + 1] = g
            cols[i * 3 + 2] = b

            // Trail dots — small offset perpendicular to drift, twinkly
            const wobble = Math.sin(time * 4.0 + i * 0.7) * 0.18 * fade
            dotPos[i * 3 + 0] = p.x + wobble
            dotPos[i * 3 + 1] = p.y + Math.cos(time * 3.5 + i * 0.6) * 0.12
            dotPos[i * 3 + 2] = p.z + Math.cos(time * 4.0 + i * 0.7) * 0.18 * fade
            const tw = 0.5 + 0.5 * Math.sin(time * 6.0 + i)
            dotCol[i * 3 + 0] = fade * tw
            dotCol[i * 3 + 1] = fade * tw
            dotCol[i * 3 + 2] = fade * tw
        }
        this.trailGeometry.attributes.position.needsUpdate = true
        this.trailGeometry.attributes.color.needsUpdate = true
        this.trailDotGeometry.attributes.position.needsUpdate = true
        this.trailDotGeometry.attributes.color.needsUpdate = true
    }
}
