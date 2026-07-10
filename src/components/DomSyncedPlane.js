import * as THREE from 'three';
import defaultFragment from '../shaders/plane-fragment.glsl';
import defaultVertex from '../shaders/plane-vertex.glsl';

const DEFAULT_UNIFORMS = {
  uPlaneSizes: [0, 0],
  uStrength: 0,
  uProgress: 0,
  uAlpha: 0,
  uSaturation: 0,
  uRGBSplit: 0,
};

// A WebGL plane that tracks an invisible DOM <img> placeholder's position/size.
// The <img> only exists for layout, hitboxes and scroll bounds - the plane is
// what's actually visible, cover-fit via the shader's uPlaneSizes/uImageSizes ratio.
export class DomSyncedPlane {
  constructor({
    element,
    geometry,
    scene,
    texture,
    imageWidth,
    imageHeight,
    renderer,
    vertex = defaultVertex,
    fragment = defaultFragment,
    extraUniforms = {},
  }) {
    this.element = element;
    this.renderer = renderer;
    this.originalScale = { x: 0, y: 0 };

    const uniformValues = { ...DEFAULT_UNIFORMS, ...extraUniforms };
    const uniforms = { tMap: { value: texture }, uImageSizes: { value: [imageWidth, imageHeight] } };
    for (const [key, value] of Object.entries(uniformValues)) uniforms[key] = { value };
    uniforms.uViewportSizes = { value: [renderer.sizes.width, renderer.sizes.height] };

    this.material = new THREE.RawShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms,
    });

    this.mesh = new THREE.Mesh(geometry, this.material);
    scene.add(this.mesh);

    this.updateBounds();
  }

  get uniforms() {
    return this.material.uniforms;
  }

  updateBounds() {
    const bounds = this.element.getBoundingClientRect();
    const sizes = this.renderer.sizes;

    const width = bounds.width / window.innerWidth;
    const height = bounds.height / window.innerHeight;

    this.mesh.scale.x = sizes.width * width;
    this.mesh.scale.y = sizes.height * height;
    this.originalScale.x = this.mesh.scale.x;
    this.originalScale.y = this.mesh.scale.y;
    this.uniforms.uPlaneSizes.value = [this.mesh.scale.x, this.mesh.scale.y];

    const x = bounds.left / window.innerWidth;
    const y = bounds.top / window.innerHeight;
    this.mesh.position.x = -sizes.width / 2 + this.mesh.scale.x / 2 + x * sizes.width;
    this.mesh.position.y = sizes.height / 2 - this.mesh.scale.y / 2 - y * sizes.height;
    this.uniforms.uViewportSizes.value = [sizes.width, sizes.height];
  }

  setGeometry(geometry) {
    this.mesh.geometry = geometry;
  }

  // Shared-element transition: morphs this plane to the position/scale of `bounds`
  // (the "clicked thumbnail becomes the next page's hero image" effect). Appends to
  // the caller's timeline instead of owning one, so it can be sequenced.
  // targetSaturation means "fully revealed" per *this plane's* shader, not a universal
  // constant - plane-fragment.glsl treats 1 as full color, project-plane-fragment.glsl treats 0.
  transitionToProject(tl, bounds, targetSaturation = 1) {
    const sizes = this.renderer.sizes;
    const width = bounds.width / window.innerWidth;
    const height = bounds.height / window.innerHeight;
    const x = bounds.left / window.innerWidth;
    const y = bounds.top / window.innerHeight;

    const targetScaleX = sizes.width * width;
    const targetScaleY = sizes.height * height;
    const targetX = -sizes.width / 2 + targetScaleX / 2 + x * sizes.width;
    const targetY = sizes.height / 2 - targetScaleY / 2 - y * sizes.height;

    this.mesh.position.z = 0.0001;

    tl.to(this.uniforms.uSaturation, { value: targetSaturation, duration: 1.6, ease: 'power2.inOut' }, '<');
    tl.to(
      this.mesh.scale,
      {
        x: targetScaleX,
        y: targetScaleY,
        duration: 1.6,
        ease: 'power2.inOut',
        onUpdate: () => {
          this.uniforms.uPlaneSizes.value = [this.mesh.scale.x, this.mesh.scale.y];
        },
      },
      '<'
    );
    tl.to(this.mesh.position, { x: targetX, y: targetY, duration: 1.6, ease: 'power2.inOut' }, '<');
  }

  destroy() {
    this.mesh.parent?.remove(this.mesh);
    this.material.dispose();
  }
}
