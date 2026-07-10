import * as THREE from 'three';
import { Events } from './EventBus.js';

// kyoto-preview.webp is 3372x1700 but only ever displays at ~600 CSS px
// wide - cap the long edge so we don't upload 5.7M texels for nothing.
const MAX_TEXTURE_DIMENSION = 1600;

// Loads images (fetch -> blob -> createImageBitmap) with caching/de-dup
// and automatic downsizing + mipmaps.
export class AssetManager {
  constructor(eventBus) {
    this.eventBus = eventBus;
    this._cache = new Map(); // key -> { texture, refCount }
    this._inflight = new Map(); // key -> Promise
  }

  async load(key, factory) {
    const cached = this._cache.get(key);
    if (cached) {
      cached.refCount++;
      return cached.texture;
    }

    if (this._inflight.has(key)) {
      const texture = await this._inflight.get(key);
      this._cache.get(key).refCount++;
      return texture;
    }

    const promise = this._loadOne(key, factory);
    this._inflight.set(key, promise);
    const texture = await promise;
    this._inflight.delete(key);
    return texture;
  }

  async _loadOne(key, factory) {
    const source = factory();
    let texture;

    if (source instanceof HTMLCanvasElement) {
      texture = new THREE.CanvasTexture(source);
    } else if (typeof source === 'string') {
      texture = await this._loadTextureFromUrl(source);
    } else {
      throw new Error(`AssetManager: unsupported source for "${key}"`);
    }

    this._cache.set(key, { texture, refCount: 1 });
    this.eventBus.emit(Events.ASSETS_LOADED, { key });
    return texture;
  }

  async _loadTextureFromUrl(url) {
    const response = await fetch(url);
    const blob = await response.blob();

    // three.js ignores texture.flipY for ImageBitmap sources, so the flip
    // has to happen at decode time here or the image renders upside down.
    let bitmap = await createImageBitmap(blob, { imageOrientation: 'flipY' });
    bitmap = await this._downsizeIfNeeded(bitmap);

    const texture = new THREE.Texture(bitmap);
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.needsUpdate = true;
    return texture;
  }

  async _downsizeIfNeeded(bitmap) {
    const longEdge = Math.max(bitmap.width, bitmap.height);
    if (longEdge <= MAX_TEXTURE_DIMENSION) return bitmap;

    const scale = MAX_TEXTURE_DIMENSION / longEdge;
    const targetWidth = Math.round(bitmap.width * scale);
    const targetHeight = Math.round(bitmap.height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    bitmap.close();

    return createImageBitmap(canvas);
  }

  release(key) {
    const entry = this._cache.get(key);
    if (!entry) return;
    entry.refCount--;
    if (entry.refCount <= 0) {
      entry.texture.dispose();
      this._cache.delete(key);
    }
  }

  get stats() {
    return {
      cached: this._cache.size,
      inflight: this._inflight.size,
    };
  }
}
