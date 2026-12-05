import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

interface CurvedPanoramicGalleryProps {
  images: string[];
  styleMode?: "curved" | "flat";
}

interface RowSpec {
  speed: number;
  aspectPattern: number[];
  imageOffset: number;
}

const DESKTOP_ROWS: RowSpec[] = [
  { speed: -0.014, aspectPattern: [1.65, 0.85, 1.5, 1.15, 1.7, 0.9, 1.55, 1.1, 1.65], imageOffset: 0 },
  { speed: 0.011, aspectPattern: [1.2, 1.65, 0.85, 1.55, 1.4, 1.05, 1.6, 0.92, 1.45], imageOffset: 2 },
  { speed: -0.013, aspectPattern: [1.55, 1.1, 1.7, 0.88, 1.45, 1.3, 1.65, 0.95, 1.5], imageOffset: 4 },
  { speed: 0.015, aspectPattern: [0.92, 1.6, 1.35, 1.7, 1.05, 1.55, 1.25, 1.65, 0.9], imageOffset: 6 },
];

const MOBILE_ROWS: RowSpec[] = [
  { speed: -0.015, aspectPattern: [1.55, 0.88, 1.5, 1.15, 1.6, 0.95, 1.5], imageOffset: 0 },
  { speed: 0.012, aspectPattern: [1.15, 1.6, 0.9, 1.5, 1.35, 1.6, 1.05], imageOffset: 2 },
  { speed: -0.014, aspectPattern: [1.5, 1.1, 1.65, 0.9, 1.4, 1.55, 1.1], imageOffset: 4 },
  { speed: 0.016, aspectPattern: [0.95, 1.55, 1.25, 1.6, 1.05, 1.5, 0.9], imageOffset: 1 },
  { speed: -0.013, aspectPattern: [1.45, 1.0, 1.6, 0.9, 1.5, 1.2, 1.6], imageOffset: 3 },
];

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  worldAspectRatio: number,
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;

  // Use the true 3D world aspect ratio so cylinder UV mapping never stretches the photo
  const targetRatio = worldAspectRatio;
  const srcRatio = iw / ih;
  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;

  if (srcRatio > targetRatio) {
    sw = ih * targetRatio;
    sx = (iw - sw) / 2;
  } else {
    sh = iw / targetRatio;
    sy = (ih - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function buildRowAtlas(
  images: string[],
  spec: RowSpec,
  canvasWidth: number,
  canvasHeight: number,
  gutterPx: number,
  worldRowAspect: number,
  onTextureUpdate: () => void,
): { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture; disposed: { value: boolean } } {
  const canvas = document.createElement("canvas");
  canvas.width = canvasWidth;
  canvas.height = canvasHeight;
  const ctx = canvas.getContext("2d");

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.repeat.x = -1; // Prevent horizontal mirroring on cylinder BackSide
  texture.anisotropy = 4;

  const disposed = { value: false };
  const pattern = spec.aspectPattern;
  const pxPerWorldHeight = canvasWidth / worldRowAspect;
  const rawWidths = pattern.map((ratio) => ratio * pxPerWorldHeight);
  const totalGutter = gutterPx * pattern.length;
  const usableWidth = Math.max(200, canvasWidth - totalGutter);
  const rawSum = rawWidths.reduce((acc, w) => acc + w, 0);
  const scale = usableWidth / rawSum;

  const rects: { x: number; w: number; worldAspect: number; src: string }[] = [];
  let cursorX = 0;
  for (let i = 0; i < pattern.length; i += 1) {
    const w =
      i === pattern.length - 1
        ? Math.max(40, canvasWidth - gutterPx - cursorX)
        : Math.round(rawWidths[i] * scale);
    const worldAspect = (w / canvasWidth) * worldRowAspect;
    const src = images[(spec.imageOffset + i) % images.length];
    rects.push({ x: cursorX, w, worldAspect, src });
    cursorX += w + gutterPx;
  }

  if (ctx) {
    ctx.clearRect(0, 0, canvasWidth, canvasHeight);
    for (const r of rects) {
      ctx.fillStyle = "#181816";
      ctx.fillRect(r.x, 0, r.w, canvasHeight);
    }
    texture.needsUpdate = true;
  }

  // Load images asynchronously and paint into their exact non-overlapping slots
  rects.forEach((rect) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => {
      if (disposed.value || !ctx) return;
      drawImageCover(ctx, img, rect.x, 0, rect.w, canvasHeight, rect.worldAspect);
      texture.needsUpdate = true;
      onTextureUpdate();
    };
    img.src = rect.src;
  });

  return { canvas, texture, disposed };
}

export function CurvedPanoramicGallery({
  images,
  styleMode = "curved",
}: CurvedPanoramicGalleryProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const normalizedImages = useMemo(() => {
    const clean = images.map((s) => s.trim()).filter(Boolean);
    return clean.length > 0 ? clean : ["/projects/covers/traces-illustration-story.jpg"];
  }, [images]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const width = Math.max(300, container.clientWidth);
    const height = Math.max(240, container.clientHeight);
    const isMobile = width < 640;
    const isTablet = width >= 640 && width < 1024;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isMobile,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(isMobile ? 52 : 46, width / height, 0.1, 100);
    camera.position.set(0, 0, 0);
    camera.lookAt(0, 0, -1);

    const rows = isMobile ? MOBILE_ROWS : DESKTOP_ROWS;
    // Span wider than the camera's horizontal FOV so the curved wall fills 100% of the About section edge-to-edge
    const radius = styleMode === "flat" ? 60 : isMobile ? 12 : isTablet ? 11.5 : 11;
    const thetaLength =
      styleMode === "flat"
        ? 0.45
        : isMobile
          ? Math.PI * 0.65
          : isTablet
            ? Math.PI * 0.72
            : Math.PI * 0.82;
    const thetaStart = Math.PI - thetaLength / 2;

    const rowHeight = isMobile ? 1.15 : isTablet ? 1.58 : 1.78;
    const gutterWorld = isMobile ? 0.095 : 0.14;
    const rowStep = rowHeight + gutterWorld;

    const canvasW = isMobile ? 2048 : 4096;
    const canvasH = isMobile ? 256 : 512;
    const arcWorldLength = radius * thetaLength;
    const worldRowAspect = arcWorldLength / rowHeight;
    const gutterPx = Math.max(
      8,
      Math.round((gutterWorld / arcWorldLength) * canvasW),
    );

    const atlases: {
      texture: THREE.CanvasTexture;
      disposed: { value: boolean };
      speed: number;
    }[] = [];
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];

    const renderOnce = () => {
      renderer.render(scene, camera);
    };

    const totalHeight = rows.length * rowHeight + (rows.length - 1) * gutterWorld;
    const startY = totalHeight / 2 - rowHeight / 2;

    rows.forEach((spec, idx) => {
      const atlas = buildRowAtlas(
        normalizedImages,
        spec,
        canvasW,
        canvasH,
        gutterPx,
        worldRowAspect,
        renderOnce,
      );
      atlases.push({
        texture: atlas.texture,
        disposed: atlas.disposed,
        speed: spec.speed,
      });

      const geometry = new THREE.CylinderGeometry(
        radius,
        radius,
        rowHeight,
        isMobile ? 40 : 72,
        1,
        true,
        thetaStart,
        thetaLength,
      );
      const material = new THREE.MeshBasicMaterial({
        map: atlas.texture,
        side: THREE.BackSide,
        transparent: true,
      });
      geometries.push(geometry);
      materials.push(material);

      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(0, startY - idx * rowStep, 0);
      scene.add(mesh);
    });

    const handleResize = () => {
      if (!container) return;
      const nextW = Math.max(300, container.clientWidth);
      const nextH = Math.max(240, container.clientHeight);
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH);
      renderOnce();
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    renderOnce();

    const animate = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (!motionQuery.matches) {
        for (const a of atlases) {
          a.texture.offset.x = (a.texture.offset.x + a.speed * dt) % 1;
        }
        renderer.render(scene, camera);
        rafId = window.requestAnimationFrame(animate);
      }
    };

    if (!motionQuery.matches) {
      rafId = window.requestAnimationFrame(animate);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      for (const a of atlases) {
        a.disposed.value = true;
        a.texture.dispose();
      }
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [normalizedImages, styleMode]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden opacity-[0.44] select-none dark:opacity-[0.48]"
    />
  );
}
