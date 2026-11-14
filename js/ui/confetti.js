/**
 * ============================================================================
 * 模組名稱：全螢幕彩帶粒子慶祝動畫 (Confetti Animation)
 * 檔案路徑：js/ui/confetti.js
 * 核心職責：雙軌成果審核通過結案時，使用 HTML5 Canvas 繪製淡色系拉炮彩帶粒子，
 *          包含重力加速度、初速噴射與旋轉物理運算。
 * 
 * 區塊導航索引 (Block Navigation Index)：
 * 1. [Line 15-32] init() 與 resize() Canvas 視窗自適應縮放綁定
 * 2. [Line 34-60] fire() 粒子初始化生成 (淡色系色彩池、隨機速度與角速度)
 * 3. [Line 62-105] render() requestAnimationFrame 物理軌跡運算與畫布渲染
 * ============================================================================
 */

export class Confetti {
  static canvas = null;
  static ctx = null;
  static animationFrame = null;
  static particles = [];

  static init() {
    if (!this.canvas) {
      let canvas = document.getElementById('confetti-canvas');
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.id = 'confetti-canvas';
        document.body.appendChild(canvas);
      }
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.resize();
      window.addEventListener('resize', () => this.resize());
    }
  }

  static resize() {
    if (this.canvas) {
      this.canvas.width = window.innerWidth;
      this.canvas.height = window.innerHeight;
    }
  }

  static fire(count = 70) {
    this.init();
    const colors = [
      '#6B8F77', // Sage
      '#8E7AA8', // Lavender
      '#D49B65', // Apricot
      '#687E96', // Slate
      '#CD7373', // Rose
      '#B2D4BD'  // Light sage
    ];

    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: window.innerWidth * (0.3 + Math.random() * 0.4),
        y: window.innerHeight * 0.4,
        size: Math.random() * 8 + 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        vx: (Math.random() - 0.5) * 14,
        vy: (Math.random() - 0.7) * 16,
        gravity: 0.35,
        rotation: Math.random() * 360,
        rotationSpeed: (Math.random() - 0.5) * 10,
        opacity: 1
      });
    }

    if (!this.animationFrame) {
      this.render();
    }
  }

  static render() {
    if (!this.ctx) return;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      p.rotation += p.rotationSpeed;
      p.opacity -= 0.008;

      if (p.opacity <= 0 || p.y > this.canvas.height) {
        this.particles.splice(i, 1);
        continue;
      }

      this.ctx.save();
      this.ctx.translate(p.x, p.y);
      this.ctx.rotate((p.rotation * Math.PI) / 180);
      this.ctx.globalAlpha = Math.max(0, p.opacity);
      this.ctx.fillStyle = p.color;
      this.ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 1.4);
      this.ctx.restore();
    }

    if (this.particles.length > 0) {
      this.animationFrame = requestAnimationFrame(() => this.render());
    } else {
      this.animationFrame = null;
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }
}
