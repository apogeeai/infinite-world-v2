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

        const geometry = new THREE.CircleGeometry(0.018 * this.moon.distance, 32)
        const material = new THREE.MeshBasicMaterial({
            color: new THREE.Color('#E8F0FF'),
            transparent: true,
            opacity: 0,
            depthWrite: false
        })
        this.moon.mesh = new THREE.Mesh(geometry, material)
        this.moon.material = material
        this.group.add(this.moon.mesh)
    }

    setStars()
    {
        this.stars = {}
        this.stars.count = 1000
        this.stars.distance = this.outerDistance

        this.stars.update = () =>
        {
            const positionArray = new Float32Array(this.stars.count * 3)
            const sizeArray = new Float32Array(this.stars.count)
            const colorArray = new Float32Array(this.stars.count * 3)

            for(let i = 0; i < this.stars.count; i++)
            {
                const iStride3 = i * 3
                const position = new THREE.Vector3()
                position.setFromSphericalCoords(this.stars.distance, Math.acos(Math.random()), 2 * Math.PI * Math.random())
                positionArray[iStride3]     = position.x
                positionArray[iStride3 + 1] = position.y
                positionArray[iStride3 + 2] = position.z
                sizeArray[i] = Math.pow(Math.random() * 0.9, 10) + 0.1
                const color = new THREE.Color()
                color.setHSL(Math.random(), 1, 0.5 + Math.random() * 0.5)
                colorArray[iStride3]     = color.r
                colorArray[iStride3 + 1] = color.g
                colorArray[iStride3 + 2] = color.b
            }

            const geometry = new THREE.BufferGeometry()
            geometry.setAttribute('position', new THREE.Float32BufferAttribute(positionArray, 3))
            geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizeArray, 1))
            geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(colorArray, 3))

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
        // Single reusable streak — pooled
        this.shootingStar = {
            timer: 8 + Math.random() * 12,
            active: false,
            life: 0,
            maxLife: 1.4,
            from: new THREE.Vector3(),
            to: new THREE.Vector3()
        }

        const geometry = new THREE.BufferGeometry()
        const positions = new Float32Array(2 * 3)
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
        const material = new THREE.LineBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        })
        this.shootingStar.line = new THREE.Line(geometry, material)
        this.shootingStar.line.frustumCulled = false
        this.shootingStar.material = material
        this.shootingStar.geometry = geometry
        this.shootingStar.line.visible = false
        this.group.add(this.shootingStar.line)
    }

    _spawnShootingStar(nightAmount)
    {
        if(nightAmount < 0.15) return
        const r = this.outerDistance * 0.9
        const theta = Math.random() * Math.PI * 2
        const phi = Math.PI * (0.15 + Math.random() * 0.35) // upper hemisphere
        this.shootingStar.from.setFromSphericalCoords(r, phi, theta)
        const theta2 = theta + (Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 0.5)
        const phi2 = phi + 0.25 + Math.random() * 0.25
        this.shootingStar.to.setFromSphericalCoords(r, phi2, theta2)
        this.shootingStar.active = true
        this.shootingStar.life = 0
        this.shootingStar.line.visible = true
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
        this.moon.mesh.position.set(
            -sunState.position.x * this.moon.distance,
             mY * this.moon.distance,
            -sunState.position.z * this.moon.distance
        )
        this.moon.mesh.lookAt(
            playerState.position.current[0],
            playerState.position.current[1],
            playerState.position.current[2]
        )
        // Fade out when moon dips under the horizon
        const moonAbove = Math.max(0, Math.min(1, mY * 4))
        this.moon.material.opacity = nightAmount * 0.95 * moonAbove

        // Stars
        this.stars.material.uniforms.uSunPosition.value.set(sunState.position.x, sunState.position.y, sunState.position.z)
        this.stars.material.uniforms.uHeightFragments.value = this.viewport.height * this.viewport.clampedPixelRatio
        this.stars.material.uniforms.uBrightness.value = (this.stars.baseBrightness ?? 0.5) * (0.1 + nightAmount * 1.0)

        // Shooting stars
        this.shootingStar.timer -= delta
        if(this.shootingStar.timer <= 0 && !this.shootingStar.active)
        {
            this._spawnShootingStar(nightAmount)
            this.shootingStar.timer = 20 + Math.random() * 25
        }
        if(this.shootingStar.active)
        {
            this.shootingStar.life += delta
            const t = this.shootingStar.life / this.shootingStar.maxLife
            if(t >= 1)
            {
                this.shootingStar.active = false
                this.shootingStar.line.visible = false
                this.shootingStar.material.opacity = 0
            }
            else
            {
                const head = this._tmpHead.copy(this.shootingStar.from).lerp(this.shootingStar.to, t)
                const tail = this._tmpTail.copy(this.shootingStar.from).lerp(this.shootingStar.to, Math.max(0, t - 0.18))
                const positions = this.shootingStar.geometry.attributes.position.array
                positions[0] = tail.x; positions[1] = tail.y; positions[2] = tail.z
                positions[3] = head.x; positions[4] = head.y; positions[5] = head.z
                this.shootingStar.geometry.attributes.position.needsUpdate = true
                // Bright early, fade later
                this.shootingStar.material.opacity = Math.sin(t * Math.PI) * Math.min(1, nightAmount * 1.2)
            }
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
