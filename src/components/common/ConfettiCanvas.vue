<template>
  <canvas ref="canvasRef" class="confetti-canvas"></canvas>
</template>

<script setup lang="ts">
import { ref, watch, onMounted } from 'vue';
import { useUiStore } from '../../stores/ui';

const uiStore = useUiStore();
const canvasRef = ref<HTMLCanvasElement | null>(null);

watch(() => uiStore.confettiTrigger, () => {
  fireConfetti();
});

interface Particle {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  speedX: number;
  speedY: number;
  rotation: number;
  rotationSpeed: number;
}

const colors = ['#6B8F77', '#8B7E9B', '#D9822B', '#E29578', '#83C5BE', '#FFDDD2', '#E76F51'];

function fireConfetti() {
  const canvas = canvasRef.value;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const particles: Particle[] = [];
  for (let i = 0; i < 90; i++) {
    particles.push({
      x: canvas.width / 2,
      y: canvas.height * 0.45,
      w: Math.random() * 8 + 5,
      h: Math.random() * 8 + 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      speedX: (Math.random() - 0.5) * 16,
      speedY: (Math.random() - 0.7) * 18,
      rotation: Math.random() * 360,
      rotationSpeed: (Math.random() - 0.5) * 12
    });
  }

  let animationFrameId: number;
  let alpha = 1;

  function render() {
    if (!ctx || !canvas) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    alpha -= 0.012;
    if (alpha <= 0) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    ctx.globalAlpha = Math.max(0, alpha);

    particles.forEach(p => {
      p.x += p.speedX;
      p.y += p.speedY;
      p.speedY += 0.35; // gravity
      p.rotation += p.rotationSpeed;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((p.rotation * Math.PI) / 180);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    });

    animationFrameId = requestAnimationFrame(render);
  }

  render();
}

onMounted(() => {
  window.addEventListener('resize', () => {
    if (canvasRef.value) {
      canvasRef.value.width = window.innerWidth;
      canvasRef.value.height = window.innerHeight;
    }
  });
});
</script>

<style scoped>
.confetti-canvas {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 10001;
}
</style>
