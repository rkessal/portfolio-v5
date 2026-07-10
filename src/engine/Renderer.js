import * as THREE from 'three';

// Single shared WebGL renderer/scene/camera for the whole site.
// Every on-screen photo is a textured plane overlaying an invisible
// `<img>` placeholder, so the canvas renders alpha:true and sits above
// the DOM content (z-index between content and the fixed nav).
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 0);
    this.basePixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.basePixelRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight);

    this.scene = new THREE.Scene();

    // fov/distance pair the DOM<->world math in DomSyncedPlane.js is written against.
    this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
    this.camera.position.z = 5;

    this.sizes = { width: 0, height: 0 };
    this._recalcSizes();
  }

  // World-space width/height visible at z=0 - lets DomSyncedPlane convert
  // getBoundingClientRect() CSS pixels into world units.
  _recalcSizes() {
    const fov = this.camera.fov * (Math.PI / 180);
    const height = 2 * Math.tan(fov / 2) * this.camera.position.z;
    const width = height * this.camera.aspect;
    this.sizes = {
      width,
      height,
      ratioX: width / window.innerWidth,
      ratioY: height / window.innerHeight,
    };
  }

  setPixelRatio(ratio) {
    this.renderer.setPixelRatio(ratio);
  }

  resize(width, height) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this._recalcSizes();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  getInfo() {
    const info = this.renderer.info;
    return {
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      points: info.render.points,
      textures: info.memory.textures,
      geometries: info.memory.geometries,
      pixelRatio: this.renderer.getPixelRatio(),
    };
  }

  destroy() {
    this.renderer.dispose();
  }
}
