import assert from "node:assert/strict";
import { test } from "node:test";
import * as T from "three";
import { createServer } from "vite";

test("memory orbs track the camera, hide during birth and unfolding, and drop removed photos", async () => {
  const vite = await createServer({
    configFile: false, appType: "custom", optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, ws: false, watch: null },
  });
  try {
    const { makeMemoryOrbs } = await vite.ssrLoadModule("/src/memory-orbs.ts");
    const orbs = makeMemoryOrbs(new T.Texture());
    const photo = new T.Texture();
    photo.userData.squareCrop = new T.Vector2(.5, 1);
    const theme = { accent: "#ffeedd" };
    const ray = new T.Raycaster();
    for (const aspect of [.69, 1.65]) {
      const camera = new T.PerspectiveCamera(37, aspect, .1, 90);
      camera.position.set(4, 2, 10);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      const pick = (birth, opening, morph = 0) => {
        orbs.update(camera, 0, birth, opening, true, morph, 800);
        orbs.root.updateMatrixWorld();
        ray.setFromCamera(new T.Vector2(-.51 / aspect, .38), camera);
        return orbs.pick(ray);
      };
      orbs.bind(0, 4, photo, theme);
      assert.equal(pick(.3, 0), -1);
      assert.equal(pick(1, 0), 4);
      assert.equal(pick(1, 0, 1), 4);
      const dust = orbs.root.children[0].children.find(child => child.isPoints);
      assert.equal(dust.visible, true);
      assert.equal(dust.material.uniforms.picture.value, photo);
      orbs.preview(4);
      orbs.update(camera, 0, 1, 0, true, 1, 800);
      orbs.root.updateMatrixWorld();
      ray.setFromCamera(new T.Vector2(0, 0), camera);
      assert.equal(orbs.pick(ray), 4);
      assert.equal(dust.visible, false);
      orbs.preview(-1);
      assert.equal(pick(1, 0, 1), 4);
      assert.equal(dust.visible, true);
      orbs.bind(0, 8, photo, theme);
      assert.equal(pick(1, 0, 1), 8);
      orbs.bind(0, 4, photo, theme);
      assert.equal(pick(1, 0), 4);
      assert.equal(dust.visible, false);
      assert.equal(pick(1, 1), -1);
      assert.equal(pick(1, 0), 4);
      orbs.bind(0, 4, undefined, theme);
      assert.equal(pick(1, 0), -1);
    }
  } finally {
    await vite.close();
  }
});
