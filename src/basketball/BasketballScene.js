import React, { useRef } from "react";
import { GLView } from "expo-gl";
import { Renderer } from "expo-three";
import * as THREE from "three";
import { BALL_RADIUS } from "./basketballEngine";

// Imperative renderer. The parent receives the imperative API via `onReady`
// (and the forwarded ref) and pushes transforms every animation frame. No game
// logic lives here — it only draws what the engine computes.
const BasketballScene = React.forwardRef(function BasketballScene(
  { court, onReady },
  ref
) {
  const api = useRef({});

  const onContextCreate = (gl) => {
    const { drawingBufferWidth: w, drawingBufferHeight: h } = gl;
    const renderer = new Renderer({ gl });
    renderer.setSize(w, h);
    renderer.setClearColor(0x101826, 1);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x101826, 14, 30);

    const camera = new THREE.PerspectiveCamera(55, w / h, 0.1, 100);
    camera.position.set(0, 5, 11);
    camera.lookAt(0, 3, 0);

    scene.add(new THREE.AmbientLight(0xffffff, 0.65));
    const key = new THREE.DirectionalLight(0xffffff, 1.0);
    key.position.set(4, 10, 8);
    scene.add(key);

    // Floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 30),
      new THREE.MeshStandardMaterial({ color: 0xc26b2c })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = court.floorY;
    scene.add(floor);

    // Backboard
    const bb = court.backboard;
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(bb.halfW * 2, bb.halfH * 2, 0.1),
      new THREE.MeshStandardMaterial({ color: 0xffffff })
    );
    board.position.set(bb.cx, bb.cy, bb.z - 0.05);
    scene.add(board);

    // Backboard shooter's square
    const square = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.7, 0.02),
      new THREE.MeshStandardMaterial({ color: 0xff5722 })
    );
    square.position.set(bb.cx, bb.cy - 0.4, bb.z + 0.02);
    scene.add(square);

    // Rim
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(court.rim.radius, 0.05, 12, 32),
      new THREE.MeshStandardMaterial({ color: 0xff5722 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(court.rim.x, court.rim.y, court.rim.z);
    scene.add(rim);

    // Net (open cone of line segments)
    const netMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.6,
    });
    const netGroup = new THREE.Group();
    const segs = 12;
    for (let i = 0; i < segs; i += 1) {
      const a = (i / segs) * Math.PI * 2;
      const top = new THREE.Vector3(
        Math.cos(a) * court.rim.radius,
        0,
        Math.sin(a) * court.rim.radius
      );
      const bot = new THREE.Vector3(
        Math.cos(a) * court.rim.radius * 0.6,
        -0.7,
        Math.sin(a) * court.rim.radius * 0.6
      );
      netGroup.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([top, bot]),
          netMat
        )
      );
    }
    netGroup.position.set(court.rim.x, court.rim.y, court.rim.z);
    scene.add(netGroup);

    // Ball
    const ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS, 24, 24),
      new THREE.MeshStandardMaterial({ color: 0xf08020, roughness: 0.85 })
    );
    ballMesh.position.set(court.ballRest.x, court.ballRest.y, court.ballRest.z);
    scene.add(ballMesh);

    // Preview arc dots
    const previewGroup = new THREE.Group();
    scene.add(previewGroup);
    const previewMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    // Imperative API used by the session
    api.current.setBall = (b) => {
      ballMesh.position.set(b.x, b.y, b.z);
      ballMesh.rotation.x = b.spin ?? 0;
    };
    api.current.setPreview = (points) => {
      while (previewGroup.children.length) {
        const child = previewGroup.children.pop();
        child.geometry?.dispose?.();
      }
      points.forEach((p, i) => {
        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(i % 3 === 0 ? 0.06 : 0.04, 6, 6),
          previewMat
        );
        dot.position.set(p.x, p.y, p.z);
        previewGroup.add(dot);
      });
    };

    onReady?.(api.current);

    const render = () => {
      api.current._raf = requestAnimationFrame(render);
      renderer.render(scene, camera);
      gl.endFrameEXP();
    };
    render();
  };

  React.useImperativeHandle(ref, () => api.current);

  React.useEffect(
    () => () => {
      if (api.current._raf) cancelAnimationFrame(api.current._raf);
    },
    []
  );

  return <GLView style={{ flex: 1 }} onContextCreate={onContextCreate} />;
});

export default BasketballScene;
