// The page is readable on its own; the 3D scene is loaded after it and only adds to it.
import('./scene.js').catch((err) => {
  console.error(err);
  document.body.classList.add('no-scene'); // no WebGL or no network: keep the painted sky, show all text
});
