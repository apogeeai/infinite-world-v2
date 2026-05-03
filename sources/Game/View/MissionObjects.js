import * as THREE from 'three'

import View from '@/View/View.js'
import State from '@/State/State.js'

const FLOWER_COLORS = ['#FF6FB7', '#FFD24A', '#FFFFFF', '#FF8855', '#C77BFF']

function makeSparkleTexture()
{
    const size = 32
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(0.5, 'rgba(255,255,255,0.4)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, size, size)
    return new THREE.CanvasTexture(canvas)
}

export default class MissionObjects
{
    constructor()
    {
        this.view = View.getInstance()
        this.state = State.getInstance()
        this.scene = this.view.scene

        this.group = new THREE.Group()
        this.scene.add(this.group)

        this.spawnRadius = 22
        this.recycleRadius = 35

        this.sparkleTex = makeSparkleTexture()

        this._setSeedPuffs()
        this._setFlowers()
        this._setSparkles()

        this._sparkleTimer = 0
        this._tmpVec = new THREE.Vector3()
    }

    _setSeedPuffs()
    {
        this.seedPuffs = []
        const count = 20
        const geo = new THREE.SphereGeometry(0.22, 10, 10)
        for(let i = 0; i < count; i++)
        {
            const mat = new THREE.MeshBasicMaterial({
                color: 0xffffff,
                transparent: true,
                opacity: 0.85,
                depthWrite: false
            })
            const mesh = new THREE.Mesh(geo, mat)
            // Soft halo sprite
            const haloMat = new THREE.SpriteMaterial({
                map: this.sparkleTex,
                color: 0xffffff,
                transparent: true,
                opacity: 0.45,
                depthWrite: false,
                blending: THREE.AdditiveBlending
            })
            const halo = new THREE.Sprite(haloMat)
            halo.scale.setScalar(1.1)
            mesh.add(halo)

            this.group.add(mesh)
            this.seedPuffs.push({
                mesh,
                mat,
                haloMat,
                velocity: new THREE.Vector3(),
                completed: false,
                spawned: false
            })
        }
    }

    _setFlowers()
    {
        this.flowers = []
        const count = 16
        const stemGeo = new THREE.CylinderGeometry(0.04, 0.06, 0.5, 6)
        const headGeo = new THREE.SphereGeometry(0.18, 10, 10)
        for(let i = 0; i < count; i++)
        {
            const stem = new THREE.Mesh(
                stemGeo,
                new THREE.MeshBasicMaterial({ color: 0x2c8a3a })
            )
            const head = new THREE.Mesh(
                headGeo,
                new THREE.MeshBasicMaterial({ color: FLOWER_COLORS[i % FLOWER_COLORS.length] })
            )
            head.position.y = 0.32
            const flower = new THREE.Group()
            flower.add(stem)
            flower.add(head)
            flower.scale.setScalar(0.6)
            this.group.add(flower)
            this.flowers.push({
                group: flower,
                head,
                bloomed: false,
                spawned: false,
                bloomT: 0
            })
        }
    }

    _setSparkles()
    {
        this.sparkles = []
        const count = 30
        for(let i = 0; i < count; i++)
        {
            const mat = new THREE.SpriteMaterial({
                map: this.sparkleTex,
                color: new THREE.Color('#FFFBC2'),
                transparent: true,
                opacity: 0,
                depthWrite: false,
                blending: THREE.AdditiveBlending
            })
            const sprite = new THREE.Sprite(mat)
            sprite.scale.setScalar(0.35)
            sprite.visible = false
            this.group.add(sprite)
            this.sparkles.push({
                sprite,
                mat,
                active: false,
                life: 0,
                maxLife: 0.9
            })
        }
    }

    _ensureSpawn(item, px, pz)
    {
        if(item.spawned) return
        const a = Math.random() * Math.PI * 2
        const r = 4 + Math.random() * (this.spawnRadius - 4)
        const x = px + Math.cos(a) * r
        const z = pz + Math.sin(a) * r
        const elev = this.state.chunks.getElevationForPosition(x, z)
        const y = (elev || 0)
        if(item.mesh)
        {
            item.mesh.position.set(x, y + 0.4, z)
            item.velocity.set(0, 0, 0)
            item.mat.opacity = 0.85
            item.haloMat.opacity = 0.45
            item.completed = false
        }
        else if(item.group)
        {
            item.group.position.set(x, y, z)
            item.bloomed = false
            item.bloomT = 0
            item.group.scale.setScalar(0.6)
            const c = new THREE.Color(FLOWER_COLORS[Math.floor(Math.random() * FLOWER_COLORS.length)])
            item.head.material.color.copy(c)
        }
        item.spawned = true
    }

    update()
    {
        if(this.state.paused) return

        const player = this.state.player
        const delta = Math.min(this.state.time.delta, 0.1)
        const px = player.position.current[0]
        const py = player.position.current[1]
        const pz = player.position.current[2]
        const breezeRadius = player.breezeRadius || 8
        const speed = Math.hypot(player.velocity[0], player.velocity[2])

        // ----- Seed puffs -----
        for(const puff of this.seedPuffs)
        {
            this._ensureSpawn(puff, px, pz)

            const dx = puff.mesh.position.x - px
            const dz = puff.mesh.position.z - pz
            const dist = Math.hypot(dx, dz)

            if(dist < breezeRadius && !puff.completed)
            {
                const inv = 1 / Math.max(dist, 0.0001)
                const fall = (1 - dist / breezeRadius)
                puff.velocity.x += dx * inv * delta * (speed + 1) * 4 * fall
                puff.velocity.z += dz * inv * delta * (speed + 1) * 4 * fall
                puff.velocity.y += delta * 0.8 * fall
            }

            puff.mesh.position.x += puff.velocity.x * delta
            puff.mesh.position.y += puff.velocity.y * delta
            puff.mesh.position.z += puff.velocity.z * delta
            puff.velocity.multiplyScalar(0.96)

            const speedSq = puff.velocity.x * puff.velocity.x + puff.velocity.z * puff.velocity.z
            if(!puff.completed && speedSq > 1.4)
            {
                puff.completed = true
                this.state.addMissionProgress('seed_puffs', 1)
                this.state.addScore(10)
            }

            if(puff.completed)
            {
                puff.mat.opacity *= 0.94
                puff.haloMat.opacity *= 0.94
                if(puff.mat.opacity < 0.04)
                    puff.spawned = false
            }

            // Recycle if drifted far
            const farX = puff.mesh.position.x - px
            const farZ = puff.mesh.position.z - pz
            if(Math.hypot(farX, farZ) > this.recycleRadius)
                puff.spawned = false
        }

        // ----- Flowers -----
        for(const flower of this.flowers)
        {
            this._ensureSpawn(flower, px, pz)

            const dx = flower.group.position.x - px
            const dz = flower.group.position.z - pz
            const dist = Math.hypot(dx, dz)

            if(!flower.bloomed && dist < 4)
            {
                flower.bloomed = true
                this.state.addMissionProgress('flowers', 1)
                this.state.addScore(15)
            }

            if(flower.bloomed && flower.bloomT < 1)
            {
                flower.bloomT = Math.min(1, flower.bloomT + delta * 2.0)
                const s = 0.6 + flower.bloomT * 0.9
                flower.group.scale.setScalar(s)
            }

            // Gentle sway in breeze
            if(dist < 6)
                flower.group.rotation.z = Math.sin(this.state.time.elapsed * 2 + flower.group.position.x) * 0.18 * (1 - dist / 6)
            else
                flower.group.rotation.z *= 0.95

            if(dist > this.recycleRadius)
                flower.spawned = false
        }

        // ----- Sparkles (count toward sparkle mission) -----
        this._sparkleTimer += delta
        if(speed > 0.6 && this._sparkleTimer > 0.08)
        {
            const s = this.sparkles.find(x => !x.active)
            if(s)
            {
                const a = Math.random() * Math.PI * 2
                const r = Math.random() * breezeRadius
                const sx = px + Math.cos(a) * r
                const sz = pz + Math.sin(a) * r
                const elev = this.state.chunks.getElevationForPosition(sx, sz)
                s.sprite.position.set(sx, (elev || 0) + 0.3 + Math.random() * 0.6, sz)
                s.mat.opacity = 0.85
                s.sprite.visible = true
                s.active = true
                s.life = 0
                this.state.addMissionProgress('sparkle', 1)
                this.state.addScore(0.2)
            }
            this._sparkleTimer = 0
        }

        for(const s of this.sparkles)
        {
            if(!s.active) continue
            s.life += delta
            const t = s.life / s.maxLife
            if(t >= 1)
            {
                s.active = false
                s.sprite.visible = false
                continue
            }
            s.mat.opacity = (1 - t) * 0.85
            s.sprite.position.y += delta * 0.5
        }
    }
}
