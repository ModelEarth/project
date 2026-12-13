/* The page scrolls over a goal world's scene in #fullscreen until the scene is clicked, as localsite does for the Earth map
   (localsite.js initEarthScrollCover). Then the scene takes the wheel, to zoom or move, until the pointer leaves #fullscreen
   or something outside it is clicked. Load it in the page's <head>, before the scene's own scripts:
     <script src="../scene-scroll.js"></script>
   The scene is what's marked data-scene in #fullscreen (a canvas, or the element around it), and the Goals plugin's iframe
   (iframe.goals-scene, added by the episode's script). #fullscreen has .scene-scroll, and .scene-active once it's clicked.
   - A canvas: the wheel over it is kept from the scene's own listeners, so the page scrolls instead. On touch screens a
     vertical swipe scrolls the page too (touch-action: pan-y), until a tap makes it the scene's.
   - The iframe: the page can't see the wheel inside it, so it doesn't take the pointer (pointer-events: none) until a click,
     which goes to #fullscreen beneath it and isn't passed on to the scene.
   Full screen (the Fullscreen API, or energy/'s full browser window) gives the scene the wheel without a click. */
(function () {
  const SCENE = "[data-scene], iframe.goals-scene";
  const STYLE = `
#fullscreen.scene-scroll:not(.scene-active) iframe.goals-scene { pointer-events: none; }
#fullscreen.scene-scroll:not(.scene-active) :is(canvas[data-scene], [data-scene] canvas) { touch-action: pan-y !important; }
`;
  let fullscreen = null;
  const active = () => !!fullscreen && fullscreen.classList.contains("scene-active");
  const whole = () => !!document.fullscreenElement || document.documentElement.classList.contains("energy-full-browser");
  function setActive(on) {
    if (fullscreen) fullscreen.classList.toggle("scene-active", on);
  }
  // Whether a pointer event at this target is on the scene: the scene itself, or #fullscreen where the iframe ignores the pointer.
  function onScene(e) {
    const t = e.target;
    if (!fullscreen || !(t instanceof Element) || !fullscreen.contains(t)) return false;
    return !!t.closest(SCENE) || (t === fullscreen && !!fullscreen.querySelector("iframe.goals-scene"));
  }
  // Ahead of the scene's own wheel listeners (capturing on window, from the <head>), so the page scrolls by default.
  addEventListener("wheel", (e) => {
    if (active() || whole() || !onScene(e)) return;
    e.stopImmediatePropagation();
  }, { capture: true });
  addEventListener("pointerdown", (e) => {
    if (!fullscreen) return;
    if (onScene(e)) setActive(true);
    else if (!fullscreen.contains(e.target)) setActive(false);
  }, true);
  function start() {
    fullscreen = document.getElementById("fullscreen");
    if (!fullscreen) return;
    fullscreen.classList.add("scene-scroll");
    const style = document.createElement("style");
    style.textContent = STYLE;
    document.head.append(style);
    // The parent page sees the pointer leave the iframe too, as it leaves #fullscreen
    fullscreen.addEventListener("mouseleave", () => setActive(false));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
