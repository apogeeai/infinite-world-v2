import Camera from './Camera.js'
import Chunks from './Chunks.js'
import Grass from './Grass.js'
import Noises from './Noises.js'
import Player from './Player.js'
import Renderer from './Renderer.js'
import Sky from './Sky.js'
import Terrains from './Terrains.js'
import Water from './Water.js'
import MissionObjects from './MissionObjects.js'
import Ambience from './Ambience.js'

import * as THREE from 'three'

export default class View
{
    static instance

    static getInstance()
    {
        return View.instance
    }

    constructor()
    {
        if(View.instance)
            return View.instance

        View.instance = this

        this.scene = new THREE.Scene()
        
        this.camera = new Camera()
        this.renderer = new Renderer()
        this.noises = new Noises()
        this.sky = new Sky()
        this.water = new Water()
        this.terrains = new Terrains()
        this.chunks = new Chunks()
        this.player = new Player()
        this.grass = new Grass()
        this.missionObjects = new MissionObjects()
        this.ambience = new Ambience()
    }

    resize()
    {
        this.camera.resize()
        this.renderer.resize()
        this.sky.resize()
        this.terrains.resize()
    }

    update()
    {
        this.sky.update()
        this.water.update()
        this.terrains.update()
        this.chunks.update()
        this.player.update()
        this.grass.update()
        this.missionObjects.update()
        this.ambience.update()
        this.camera.update()
        this.renderer.update()
    }

    // Photo-mode tick: simulation is frozen but the camera/renderer keep
    // running so the player can reframe and the canvas can be captured.
    updateRenderOnly()
    {
        this.sky.update()
        this.camera.update()
        this.renderer.update()
    }

    destroy()
    {
    }
}