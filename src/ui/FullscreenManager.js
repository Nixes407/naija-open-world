export default class FullscreenManager {
  constructor(orientationGuard = null) {
    this._guard = orientationGuard;
    this._buildButton();
    this._attachEvents();
  }

  _buildButton() {
    // Hidden — Fullscreen is cleanly docked inside the top-right GTA HUD strip (no floating top-center box!)
    this.btn = document.createElement('div');
    this.btn.id = 'fullscreen-btn';
    this.btn.style.display = 'none';
    this.btn.textContent = 'FS';
    document.body.appendChild(this.btn);
  }

  _attachEvents() {
    // Toggle on click and touch
    const toggle = (e) => {
      e.preventDefault();
      this.toggle();
    };
    this.btn.addEventListener('click', toggle);
    this.btn.addEventListener('touchstart', toggle,
      { passive: false }
    );

    // Update icon when fullscreen changes
    const onFSChange = () => {
      this._updateIcon();
      // After entering fullscreen, request
      // landscape lock — this is when it works
      if (this.isFullscreen() && this._guard) {
        if (screen.orientation && 
            screen.orientation.lock) {
          screen.orientation.lock('landscape')
            .catch(() => {
              // Still fails on iOS — expected
            });
        }
      }
    };
    document.addEventListener(
      'fullscreenchange', onFSChange
    );
    document.addEventListener(
      'webkitfullscreenchange', onFSChange
    );
  }

  isFullscreen() {
    return !!(
      document.fullscreenElement ||
      document.webkitFullscreenElement
    );
  }

  toggle() {
    if (this.isFullscreen()) {
      this.exit();
    } else {
      this.enter();
    }
  }

  enter() {
    const el = document.documentElement;
    const goFS =
      el.requestFullscreen?.bind(el) ||
      el.webkitRequestFullscreen?.bind(el);
    if (goFS) {
      try {
        // Legacy WebKit may return void instead of a Promise.
        Promise.resolve(goFS()).then(() => {
          if (screen.orientation?.lock) {
            screen.orientation
              .lock('landscape')
              .catch(() => {});
          }
        }).catch(() => {});
      } catch {
        // Fullscreen is unsupported or denied — fail silently.
      }
    }
  }

  exit() {
    if (document.exitFullscreen) {
      document.exitFullscreen();
    } else if (document.webkitExitFullscreen) {
      document.webkitExitFullscreen();
    }
  }

  _updateIcon() {
    // ⛶ = enter fullscreen, ⛶ = exit
    this.btn.textContent =
      this.isFullscreen() ? '✕ FS' : 'FS';
    this.btn.style.background = 
      this.isFullscreen()
        ? 'rgba(255,215,0,0.3)'
        : 'rgba(0,0,0,0.55)';
  }
}
