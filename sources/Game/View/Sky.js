import * as THREE from 'three'

import Game from '@/Game.js'
import View from '@/View/View.js'
import State from '@/State/State.js'
import Debug from '@/Debug/Debug.js'
import SkyBackgroundMaterial from './Materials/SkyBackgroundMaterial.js'
import SkySphereMaterial from './Materials/SkySphereMaterial.js'
import StarsMaterial from './Materials/StarsMaterial.js'

// Brighter toy-island palette
const PALETTE = {
    dayTop:    new THREE.Color('#1EA7FF'),
    dayBottom: new THREE.Color('#C9F7FF'),
    duskTop:   new THREE.Color('#9B72D9'),
    duskBottom:new THREE.Color('#FFC98B'),
    nightTop:  new THREE.Color('#0A1A40'),
    nightBottom:new THREE.Color('#3C4A7A')
}

export default class Sky
{
    constructor()
    {
        this.game = Game.getInstance()
        this.view = View.getInstance()
        this.state = State.getInstance()
        this.debug = Debug.getInstance()

        this.viewport = this.state.viewport
        this.renderer = this.view.renderer
        this.scene = this.view.scene

        this.outerDistance = 1000

        this.group = new THREE.Group()
        this.scene.add(this.group)

        this.setCustomRender()
        this.setBackground()
        this.setSphere()
        this.setSun()
        this.setMoon()
        this.setStars()
        this.setShootingStar()
        this.setDebug()
    }

    setCustomRender()
    {
        this.customRender = {}
        this.customRender.scene = new THREE.Scene()
        this.customRender.camera = this.view.camera.instance.clone()
        this.customRender.resolutionRatio = 0.1
        this.customRender.renderTarget = new THREE.WebGLRenderTarget(
            this.viewport.width * this.customRender.resolutionRatio,
            this.viewport.height * this.customRender.resolutionRatio,
            { generateMipmaps: false }
        )
        this.customRender.texture = this.customRender.renderTarget.texture
    }

    setBackground()
    {
        this.background = {}
        this.background.geometry = new THREE.PlaneGeometry(2, 2)
        this.background.material = new SkyBackgroundMaterial()
        this.background.material.uniforms.uTexture.value = this.customRender.renderTarget.texture
        this.background.material.depthTest = false
        this.background.material.depthWrite = false
        this.background.mesh = new THREE.Mesh(this.background.geometry, this.background.material)
        this.background.mesh.frustumCulled = false
        this.group.add(this.background.mesh)
    }

    setSphere()
    {
        this.sphere = {}
        this.sphere.widthSegments = 128
        this.sphere.heightSegments = 64
        this.sphere.update = () =>
        {
            const geometry = new THREE.SphereGeometry(10, this.sphere.widthSegments, this.sphere.heightSegments)
            if(this.sphere.geometry)
            {
                this.sphere.geometry.dispose()
                this.sphere.mesh.geometry = this.sphere.geometry
            }
            this.sphere.geometry = geometry
        }
        this.sphere.material = new SkySphereMaterial()

        // Initial palette (will be lerped each frame from DayCycle amounts)
        this.sphere.material.uniforms.uColorDayCycleLow.value.copy(PALETTE.dayBottom)
        this.sphere.material.uniforms.uColorDayCycleHigh.value.copy(PALETTE.dayTop)
        this.sphere.material.uniforms.uColorNightLow.value.copy(PALETTE.nightBottom)
        this.sphere.material.uniforms.uColorNightHigh.value.copy(PALETTE.nightTop)
        this.sphere.material.uniforms.uColorSun.value.set('#ff8a3a')
        this.sphere.material.uniforms.uColorDawn.value.set('#ff4a1a')
        this.sphere.material.uniforms.uDayCycleProgress.value = 0
        this.sphere.material.side = THREE.BackSide

        this.sphere.update()

        this.sphere.mesh = new THREE.Mesh(this.sphere.geometry, this.sphere.material)
        this.customRender.scene.add(this.sphere.mesh)

        // Reusable color for per-frame lerps
        this._tmpColorLow = new THREE.Color()
        this._tmpColorHigh = new THREE.Color()
        // Reusable vectors for shooting-star lerp endpoints
        this._tmpHead = new THREE.Vector3()
        this._tmpTail = new THREE.Vector3()
    }

    setSun()
    {
        this.sun = {}
        this.sun.distance = this.outerDistance - 50

        const geometry = new THREE.CircleGeometry(0.02 * this.sun.distance, 32)
        const material = new THREE.MeshBasicMaterial({ color: 0xffffff })
        this.sun.mesh = new THREE.Mesh(geometry, material)
        this.group.add(this.sun.mesh)
    }

    setMoon()
    {
        this.moon = {}
        this.moon.distance = this.outerDistance - 60

        // Detailed moon texture: warm cream disc with shaded craters and a soft glow halo
        const tex = this._makeMoonTexture()
        const size = 0.045 * this.moon.distance
        const geometry = new THREE.PlaneGeometry(size, size)
        const material = new THREE.MeshBasicMaterial({
            map: tex,
            transparent: true,
            opacity: 0,
            depthWrite: false
        })
        this.moon.mesh = new THREE.Mesh(geometry, material)
        this.moon.material = material
        this.group.add(this.moon.mesh)

        // Soft halo behind the moon
        const haloTex = this._makeMoonHaloTexture()
        const haloMat = new THREE.MeshBasicMaterial({
            map: haloTex,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        })
        this.moon.halo = new THREE.Mesh(new THREE.PlaneGeometry(size * 2.4, size * 2.4), haloMat)
        this.moon.haloMaterial = haloMat
        this.group.add(this.moon.halo)
    }

    _makeMoonTexture()
    {
        const size = 256
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = size
        const ctx = canvas.getContext('2d')
        const cx = size / 2, cy = size / 2, r = size / 2 - 4

        // Base disc with soft directional shading
        const base = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.25, r * 0.15, cx, cy, r)
        base.addColorStop(0, '#fffaea')
        base.addColorStop(0.55, '#f1e9cf')
        base.addColorStop(0.85, '#c8bfa3')
        base.addColorStop(1, '#928a72')
        ctx.fillStyle = base
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill()

        // Subtle maria (darker plains)
        ctx.save()
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip()
        const maria = [
            [0.05, -0.25, 0.55, 'rgba(120,114,96,0.18)'],
            [-0.30, 0.20, 0.40, 'rgba(120,114,96,0.16)'],
            [0.35,  0.30, 0.30, 'rgba(120,114,96,0.14)'],
        ]
        for(const [mx, my, ms, col] of maria)
        {
            const px = cx + mx * r, py = cy + my * r, mr = ms * r
            const g = ctx.createRadialGradient(px, py, mr * 0.1, px, py, mr)
            g.addColorStop(0, col)
            g.addColorStop(1, 'rgba(0,0,0,0)')
            ctx.fillStyle = g
            ctx.beginPath(); ctx.arc(px, py, mr, 0, Math.PI * 2); ctx.fill()
        }

        // Craters
        const craters = [
            [-0.40, -0.45, 0.09], [ 0.30, -0.55, 0.06], [ 0.55, -0.10, 0.07],
            [ 0.10, -0.05, 0.05], [-0.55,  0.10, 0.10], [-0.20,  0.50, 0.08],
            [ 0.40,  0.45, 0.07], [ 0.62,  0.20, 0.05], [-0.10, -0.30, 0.04],
            [-0.30, -0.10, 0.035],[ 0.05,  0.30, 0.045],[-0.45,  0.40, 0.05],
            [ 0.20,  0.05, 0.03], [ 0.55, -0.40, 0.04], [-0.10,  0.10, 0.03],
            [ 0.45, -0.25, 0.035],[-0.50, -0.20, 0.04], [ 0.00,  0.55, 0.05],
        ]
        for(const [x, y, sz] of craters)
        {
            const px = cx + x * r, py = cy + y * r, cr = sz * r
            // Shadow side
            const shadow = ctx.createRadialGradient(px + cr * 0.25, py + cr * 0.25, cr * 0.05, px, py, cr)
            shadow.addColorStop(0, 'rgba(60,55,45,0.55)')
            shadow.addColorStop(0.7, 'rgba(70,64,52,0.30)')
            shadow.addColorStop(1, 'rgba(0,0,0,0)')
            ctx.fillStyle = shadow
            ctx.beginPath(); ctx.arc(px, py, cr, 0, Math.PI * 2); ctx.fill()
            // Highlight rim
            const rim = ctx.createRadialGradient(px - cr * 0.35, py - cr * 0.35, cr * 0.1, px - cr * 0.35, py - cr * 0.35, cr * 0.6)
            rim.addColorStop(0, 'rgba(255,250,230,0.45)')
            rim.addColorStop(1, 'rgba(255,250,230,0)')
            ctx.fillStyle = rim
            ctx.beginPath(); ctx.arc(px, py, cr, 0, Math.PI * 2); ctx.fill()
        }
        ctx.restore()

        // Soft outer terminator darkening
        const term = ctx.createRadialGradient(cx, cy, r * 0.6, cx, cy, r)
        term.addColorStop(0, 'rgba(0,0,0,0)')
        term.addColorStop(1, 'rgba(0,0,0,0.30)')
        ctx.fillStyle = term
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill()

        const t = new THREE.CanvasTexture(canvas)
        t.anisotropy = 4
        return t
    }

    _makeMoonHaloTexture()
    {
        const size = 256
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = size
        const ctx = canvas.getContext('2d')
        const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.12, size / 2, size / 2, size / 2)
        grad.addColorStop(0, 'rgba(220,230,255,0.55)')
        grad.addColorStop(0.4, 'rgba(180,200,255,0.18)')
        grad.addColorStop(1, 'rgba(180,200,255,0)')
        ctx.fillStyle = grad
        ctx.fillRect(0, 0, size, size)
        return new THREE.CanvasTexture(canvas)
    }

    setStars()
    {
        this.stars = {}
        this.stars.count = 2800
        this.stars.distance = this.outerDistance

        this.stars.update = () =>
        {
            const positionArray = new Float32Array(this.stars.count * 3)
            const sizeArray = new Float32Array(this.stars.count)
            const colorArray = new Float32Array(this.stars.count * 3)
            const twinkleArray = new Float32Array(this.stars.count * 2)

            const tmpColor = new THREE.Color()
            for(let i = 0; i < this.stars.count; i++)
            {
                const iStride3 = i * 3
                const iStride2 = i * 2
                // Even sphere distribution
                const phi = Math.acos(1 - Math.random() * 1.7)
                const theta = 2 * Math.PI * Math.random()
                const sinPhi = Math.sin(phi)
                positionArray[iStride3]     = this.stars.distance * sinPhi * Math.cos(theta)
                positionArray[iStride3 + 1] = this.stars.distance * Math.cos(phi)
                positionArray[iStride3 + 2] = this.stars.distance * sinPhi * Math.sin(theta)

                // Realistic magnitude distribution: most are tiny, very few are noticeably bigger
                const r = Math.random()
                sizeArray[i] = (r < 0.97) ? (0.18 + Math.random() * 0.40) : (0.85 + Math.random() * 0.55)

                // Realistic stellar colors: mostly cool white, occasional pale yellow,
                // rare warm orange/red. All low saturation.
                const cType = Math.random()
                let hue, sat, light
                if(cType < 0.85)      { hue = 0.58 + Math.random() * 0.06; sat = 0.04 + Math.random() * 0.10; light = 0.94 + Math.random() * 0.06 }
                else if(cType < 0.96) { hue = 0.12 + Math.random() * 0.05; sat = 0.10 + Math.random() * 0.12; light = 0.88 + Math.random() * 0.08 }
                else                  { hue = 0.02 + Math.random() * 0.05; sat = 0.25 + Math.random() * 0.20; light = 0.80 + Math.random() * 0.10 }
                tmpColor.setHSL(hue, sat, light)
                colorArray[iStride3]     = tmpColor.r
                colorArray[iStride3 + 1] = tmpColor.g
                colorArray[iStride3 + 2] = tmpColor.b

                // Per-star twinkle phase + frequency (gentler)
                twinkleArray[iStride2]     = Math.random() * Math.PI * 2
                twinkleArray[iStride2 + 1] = 0.4 + Math.random() * 1.2
            }

            const geometry = new THREE.BufferGeometry()
            geometry.setAttribute('position', new THREE.Float32BufferAttribute(positionArray, 3))
            geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizeArray, 1))
            geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(colorArray, 3))
            geometry.setAttribute('aTwinkle', new THREE.Float32BufferAttribute(twinkleArray, 2))

            if(this.stars.geometry)
            {
                this.stars.geometry.dispose()
                this.stars.points.geometry = this.stars.geometry
            }
            this.stars.geometry = geometry
        }

        this.stars.update()

        this.stars.material = new StarsMaterial()
        this.stars.material.uniforms.uHeightFragments.value = this.viewport.height * this.viewport.clampedPixelRatio
        this.stars.baseBrightness = this.stars.material.uniforms.uBrightness.value

        this.stars.points = new THREE.Points(this.stars.geometry, this.stars.material)
        this.group.add(this.stars.points)
    }

    setShootingStar()
    {
        // Pool of reusable streaks for an active night sky
        const POOL = 4
        this.shootingStars = []
        this._shootingStarTimer = 2 + Math.random() * 3
        for(let i = 0; i < POOL; i++)
        {
            const geometry = new THREE.BufferGeometry()
            const positions = new Float32Array(2 * 3)
            geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
            const material = new THREE.LineBasicMaterial({
                color: 0xffffff,
                transparent: true,
                opacity: 0,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
                linewidth: 2
            })
            const line = new THREE.Line(geometry, material)
            line.frustumCulled = false
            line.visible = false
            this.group.add(line)
            this.shootingStars.push({
                line, material, geometry,
                active: false, life: 0,
                maxLife: 1.0 + Math.random() * 0.9,
                from: new THREE.Vector3(),
                to: new THREE.Vector3()
            })
        }
    }

    _spawnShootingStar(nightAmount)
    {
        if(nightAmount < 0.15) return
        const slot = this.shootingStars.find(s => !s.active)
        if(!slot) return
        const r = this.outerDistance * 0.9
        const theta = Math.random() * Math.PI * 2
        const phi = Math.PI * (0.10 + Math.random() * 0.40)
        slot.from.setFromSphericalCoords(r, phi, theta)
        const theta2 = theta + (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.55)
        const phi2 = phi + 0.20 + Math.random() * 0.30
        slot.to.setFromSphericalCoords(r, phi2, theta2)
        slot.active = true
        slot.life = 0
        slot.maxLife = 0.9 + Math.random() * 0.8
        slot.line.visible = true
    }

    setDebug()
    {
        if(!this.debug.active)
            return

        const sphereGeometryFolder = this.debug.ui.getFolder('view/sky/sphere/geometry')
        sphereGeometryFolder.add(this.sphere, 'widthSegments').min(4).max(512).step(1).onChange(() => { this.sphere.update() })
        sphereGeometryFolder.add(this.sphere, 'heightSegments').min(4).max(512).step(1).onChange(() => { this.sphere.update() })

        const starsFolder = this.debug.ui.getFolder('view/sky/stars')
        starsFolder.add(this.stars, 'count').min(100).max(50000).step(100).onChange(() => { this.stars.update() })
        starsFolder.add(this.stars.material.uniforms.uSize, 'value').min(0).max(1).step(0.0001).name('uSize')
    }

    update()
    {
        const dayState = this.state.day
        const sunState = this.state.sun
        const playerState = this.state.player
        const delta = Math.min(this.state.time.delta, 0.1)

        const dayAmount   = dayState.dayAmount   ?? 1
        const duskAmount  = dayState.duskAmount  ?? 0
        const nightAmount = dayState.nightAmount ?? 0

        // Group follows player
        this.group.position.set(
            playerState.position.current[0],
            playerState.position.current[1],
            playerState.position.current[2]
        )

        // Lerp sphere palette: night → day, then add a dusk warm tint
        this._tmpColorLow.copy(PALETTE.nightBottom).lerp(PALETTE.dayBottom, dayAmount)
        this._tmpColorHigh.copy(PALETTE.nightTop).lerp(PALETTE.dayTop, dayAmount)
        if(duskAmount > 0.001)
        {
            this._tmpColorLow.lerp(PALETTE.duskBottom, duskAmount * 0.6)
            this._tmpColorHigh.lerp(PALETTE.duskTop, duskAmount * 0.6)
        }
        this.sphere.material.uniforms.uColorDayCycleLow.value.copy(this._tmpColorLow)
        this.sphere.material.uniforms.uColorDayCycleHigh.value.copy(this._tmpColorHigh)

        this.sphere.material.uniforms.uSunPosition.value.set(sunState.position.x, sunState.position.y, sunState.position.z)
        this.sphere.material.uniforms.uDayCycleProgress.value = dayState.progress

        // Sun
        this.sun.mesh.position.set(
            sunState.position.x * this.sun.distance,
            sunState.position.y * this.sun.distance,
            sunState.position.z * this.sun.distance
        )
        this.sun.mesh.lookAt(
            playerState.position.current[0],
            playerState.position.current[1],
            playerState.position.current[2]
        )

        // Moon — opposite the sun, only visible when the moon would actually be above the horizon
        const mY = -sunState.position.y
        const mx = -sunState.position.x * this.moon.distance
        const my =  mY * this.moon.distance
        const mz = -sunState.position.z * this.moon.distance
        this.moon.mesh.position.set(mx, my, mz)
        this.moon.mesh.lookAt(
            playerState.position.current[0],
            playerState.position.current[1],
            playerState.position.current[2]
        )
        this.moon.halo.position.set(mx, my, mz)
        this.moon.halo.lookAt(
            playerState.position.current[0],
            playerState.position.current[1],
            playerState.position.current[2]
        )
        // Fade out when moon dips under the horizon
        const moonAbove = Math.max(0, Math.min(1, mY * 4))
        this.moon.material.opacity = nightAmount * 1.0 * moonAbove
        this.moon.haloMaterial.opacity = nightAmount * 0.55 * moonAbove

        // Stars
        this.stars.material.uniforms.uSunPosition.value.set(sunState.position.x, sunState.position.y, sunState.position.z)
        this.stars.material.uniforms.uHeightFragments.value = this.viewport.height * this.viewport.clampedPixelRatio
        this.stars.material.uniforms.uBrightness.value = (this.stars.baseBrightness ?? 0.6) * (0.2 + nightAmount * 1.0)
        this.stars.material.uniforms.uTime.value = this.state.time.elapsed

        // Shooting stars — frequent during always-night
        this._shootingStarTimer -= delta
        if(this._shootingStarTimer <= 0)
        {
            this._spawnShootingStar(nightAmount)
            this._shootingStarTimer = 1.8 + Math.random() * 4.5
        }
        for(const slot of this.shootingStars)
        {
            if(!slot.active) continue
            slot.life += delta
            const t = slot.life / slot.maxLife
            if(t >= 1)
            {
                slot.active = false
                slot.line.visible = false
                slot.material.opacity = 0
                continue
            }
            const head = this._tmpHead.copy(slot.from).lerp(slot.to, t)
            const tail = this._tmpTail.copy(slot.from).lerp(slot.to, Math.max(0, t - 0.18))
            const positions = slot.geometry.attributes.position.array
            positions[0] = tail.x; positions[1] = tail.y; positions[2] = tail.z
            positions[3] = head.x; positions[4] = head.y; positions[5] = head.z
            slot.geometry.attributes.position.needsUpdate = true
            slot.material.opacity = Math.sin(t * Math.PI) * Math.min(1, nightAmount * 1.2)
        }

        // Render in render target
        this.customRender.camera.quaternion.copy(this.view.camera.instance.quaternion)
        this.renderer.instance.setRenderTarget(this.customRender.renderTarget)
        this.renderer.instance.render(this.customRender.scene, this.customRender.camera)
        this.renderer.instance.setRenderTarget(null)
    }

    resize()
    {
        this.customRender.renderTarget.width = this.viewport.width * this.customRender.resolutionRatio
        this.customRender.renderTarget.height = this.viewport.height * this.customRender.resolutionRatio
    }
}
