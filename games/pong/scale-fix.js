// Added in 2026 so the original 2017 game can run in a resized window.
// p5.js 0.5.2 reads the mouse position in screen pixels, so when the 800x600
// canvas is scaled down to fit, the paddle drifts away from the pointer.
// This converts the pointer position back to canvas coordinates (and makes
// touch work the same way on phones). The game code itself is unchanged.
(function () {
  const original = p5.prototype._updateNextMouseCoords;
  p5.prototype._updateNextMouseCoords = function (e) {
    original.call(this, e);
    const canvas = this._curElement && this._curElement.elt;
    if (!canvas) return;
    const point = e.touches && e.touches.length ? e.touches[0] : e;
    if (point.clientX === undefined) return;
    const rect = canvas.getBoundingClientRect();
    this._setProperty("mouseX", (point.clientX - rect.left) * (this.width / rect.width));
    this._setProperty("mouseY", (point.clientY - rect.top) * (this.height / rect.height));
  };
  // Keep the page from scrolling while dragging the paddle on a touch screen
  document.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
})();
