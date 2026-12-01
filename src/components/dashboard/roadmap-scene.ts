import type { Task, TaskStatusKey } from '../../types';

type Point3 = [x: number, y: number, z: number];
type Point2 = [x: number, y: number];
type SceneTask = Pick<Task, 'id' | 'status' | 'progress'> & { dueSoon: boolean };
type Platform = { id: string; title: string; number: number; taskCount: number; tasks: SceneTask[] };
type RoadmapTarget = { stageId: string; taskId?: string };
type HitArea = RoadmapTarget & { path: Path2D };
type Camera = { yaw: number; pitch: number };

export const ROADMAP_TASK_COLORS: Record<TaskStatusKey, string> = {
  backlog: '#a6bed0',
  todo: '#a6bed0',
  inprogress: '#f2bf75',
  review: '#c6a5ed',
  done: '#8ae0b7',
  blocked: '#f29599',
};

export const ROADMAP_TASKS_PER_PAGE = 9;
const PLATFORM_COLORS = ['#599baf', '#8987bd', '#6eaa9b'];
const PLATFORM_SPACING = 194;
const FACES = [
  { corners: [4, 5, 6, 7], light: 0.72 },
  { corners: [5, 1, 2, 6], light: 0.48 },
  { corners: [1, 0, 3, 2], light: 0.67 },
  { corners: [0, 4, 7, 3], light: 0.53 },
  { corners: [7, 6, 2, 3], light: 1.16 },
];

function box(x: number, y: number, z: number, width: number, height: number, depth: number): Point3[] {
  const left = x - width / 2;
  const right = x + width / 2;
  const back = z - depth / 2;
  const front = z + depth / 2;
  const top = y + height;
  return [
    [left, y, back], [right, y, back], [right, top, back], [left, top, back],
    [left, y, front], [right, y, front], [right, top, front], [left, top, front],
  ];
}

function shade(color: string, light: number) {
  const value = Number.parseInt(color.slice(1), 16);
  const channels = [16, 8, 0].map(shift => Math.min(255, Math.round(((value >> shift) & 255) * light)));
  return `#${channels.map(channel => channel.toString(16).padStart(2, '0')).join('')}`;
}

function taskHeight(task: SceneTask) {
  return 34 + task.progress * 0.54;
}

export function drawRoadmap(
  canvas: HTMLCanvasElement, width: number, height: number, platforms: Platform[],
  activeId: string | undefined, camera: Camera, highlightedTaskId?: string,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx || !platforms.length) return [];

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pixelsWide = Math.round(width * dpr);
  const pixelsHigh = Math.round(height * dpr);
  if (canvas.width !== pixelsWide) canvas.width = pixelsWide;
  if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const yaw = camera.yaw * Math.PI / 180;
  const pitch = camera.pitch * Math.PI / 180;
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  const cosPitch = Math.cos(pitch);
  const sinPitch = Math.sin(pitch);
  const focalLength = 780;
  const groundY = -26;

  function cameraDepth([x, y, z]: Point3) {
    return sinPitch * y + cosPitch * (sinYaw * x + cosYaw * z);
  }

  function project([x, y, z]: Point3): Point2 {
    const depth = sinYaw * x + cosYaw * z;
    const perspective = focalLength / (focalLength - sinPitch * y - cosPitch * depth);
    return [(cosYaw * x - sinYaw * z) * perspective, (sinPitch * depth - cosPitch * y) * perspective];
  }

  const positions = platforms.map((platform, index) => ({
    ...platform,
    x: (index - (platforms.length - 1) / 2) * PLATFORM_SPACING,
    z: (index - (platforms.length - 1) / 2) * -30,
  }));
  const extent = (platforms.length - 1) * PLATFORM_SPACING / 2 + 98;
  const groundDepth = (platforms.length - 1) * 15 + 96;
  const chamfer = 15;
  const groundOutline: Point2[] = [
    [-extent + chamfer, -groundDepth], [extent - chamfer, -groundDepth],
    [extent, -groundDepth + chamfer], [extent, groundDepth - chamfer],
    [extent - chamfer, groundDepth], [-extent + chamfer, groundDepth],
    [-extent, groundDepth - chamfer], [-extent, -groundDepth + chamfer],
  ];
  const bounds = positions.flatMap(({ x, z, tasks }) => {
    const top = Math.max(12, ...tasks.map(task => taskHeight(task) + 4));
    return box(x, groundY, z, 150, top - groundY, 136).map(project);
  });
  bounds.push(...groundOutline.map(([x, z]) => project([x, groundY - 6, z])));
  const left = Math.min(...bounds.map(point => point[0]));
  const right = Math.max(...bounds.map(point => point[0]));
  const top = Math.min(...bounds.map(point => point[1]));
  const bottom = Math.max(...bounds.map(point => point[1]));
  const scale = Math.min((width - 38) / (right - left), (height - 28) / (bottom - top), 2.1);

  function screen(point: Point3): Point2 {
    const [x, y] = project(point);
    return [width / 2 + (x - (left + right) / 2) * scale, height / 2 + (y - (top + bottom) / 2) * scale];
  }

  function polygon(points: Point2[]) {
    const path = new Path2D();
    points.forEach(([x, y], index) => index ? path.lineTo(x, y) : path.moveTo(x, y));
    path.closePath();
    return path;
  }

  const hitAreas: HitArea[] = [];
  function solid(target: RoadmapTarget, vertices: Point3[], color: string, edge?: string) {
    const points = vertices.map(screen);
    for (const { corners, light } of FACES) {
      const face = corners.map(index => points[index]!);
      const [a, b, c] = face as [Point2, Point2, Point2, Point2];
      // The near face winds counterclockwise in screen coordinates.
      if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) >= 0) continue;
      const path = polygon(face);
      const upper = Math.min(...face.map(point => point[1]));
      const lower = Math.max(...face.map(point => point[1]));
      const material = ctx!.createLinearGradient(0, upper, 0, lower);
      material.addColorStop(0, shade(color, light * 1.12));
      material.addColorStop(1, shade(color, light * 0.86));
      ctx!.fillStyle = material;
      ctx!.strokeStyle = edge ?? 'rgb(224 241 255 / 34%)';
      ctx!.lineWidth = edge ? 1.6 : 0.8;
      ctx!.fill(path);
      ctx!.stroke(path);
      hitAreas.push({ ...target, path });
    }
  }

  const floor = groundOutline.map(([x, z]) => screen([x, groundY, z]));
  const floorPath = polygon(floor);
  const floorLight = ctx.createLinearGradient(0, height * 0.12, width, height * 0.93);
  floorLight.addColorStop(0, '#243650');
  floorLight.addColorStop(0.53, '#142f46');
  floorLight.addColorStop(1, '#203650');
  ctx.fillStyle = '#0a1425';
  ctx.fill(polygon(groundOutline.map(([x, z]) => screen([x, groundY - 6, z]))));
  ctx.fillStyle = floorLight;
  ctx.fill(floorPath);
  ctx.strokeStyle = 'rgb(141 185 228 / 46%)';
  ctx.lineWidth = 1;
  ctx.stroke(floorPath);

  ctx.save();
  ctx.clip(floorPath);
  for (const spacing of [20, 100]) {
    ctx.beginPath();
    for (let x = Math.ceil(-extent / spacing) * spacing; x <= extent; x += spacing) {
      ctx.moveTo(...screen([x, groundY, -groundDepth]));
      ctx.lineTo(...screen([x, groundY, groundDepth]));
    }
    for (let z = Math.ceil(-groundDepth / spacing) * spacing; z <= groundDepth; z += spacing) {
      ctx.moveTo(...screen([-extent, groundY, z]));
      ctx.lineTo(...screen([extent, groundY, z]));
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = spacing === 20 ? 'rgb(153 196 238 / 15%)' : 'rgb(153 196 238 / 30%)';
    ctx.stroke();
  }
  ctx.restore();

  if (positions.length > 1) {
    ctx.beginPath();
    positions.forEach(({ x, z }, index) => {
      const point = screen([x, groundY + 1, z]);
      if (index) ctx.lineTo(...point);
      else ctx.moveTo(...point);
    });
    ctx.strokeStyle = 'rgb(105 226 255 / 25%)';
    ctx.lineWidth = Math.max(4, scale * 7);
    ctx.stroke();
    ctx.strokeStyle = '#8fe5fa';
    ctx.lineWidth = Math.max(1.3, scale * 2);
    ctx.stroke();

    // Mark the direction between consecutive stages on the floor plane.
    for (let index = 1; index < positions.length; index += 1) {
      const previous = positions[index - 1]!;
      const next = positions[index]!;
      const x = (previous.x + next.x) / 2;
      const z = (previous.z + next.z) / 2;
      ctx.beginPath();
      ctx.moveTo(...screen([x - 7, groundY + 1, z - 7]));
      ctx.lineTo(...screen([x + 3, groundY + 1, z]));
      ctx.lineTo(...screen([x - 7, groundY + 1, z + 7]));
      ctx.stroke();
    }
  }

  positions.sort((a, b) => cameraDepth([a.x, 0, a.z]) - cameraDepth([b.x, 0, b.z]));
  for (const { id, number, x, z, tasks } of positions) {
    const selected = id === activeId;
    const color = PLATFORM_COLORS[(number - 1) % PLATFORM_COLORS.length]!;
    if (selected) {
      ctx.strokeStyle = 'rgb(146 231 252 / 73%)';
      ctx.lineWidth = 1.25;
      ctx.stroke(polygon([
        screen([x - 82, groundY, z - 67]), screen([x + 82, groundY, z - 67]),
        screen([x + 82, groundY, z + 67]), screen([x - 82, groundY, z + 67]),
      ]));
    }
    ctx.fillStyle = 'rgb(4 11 24 / 65%)';
    ctx.fill(polygon([
      [x - 72, groundY, z - 54], [x + 83, groundY, z - 54],
      [x + 83, groundY, z + 66], [x - 72, groundY, z + 66],
    ].map(point => screen(point as Point3))));
    const platformTarget = { stageId: id };
    solid(platformTarget, box(x, -22, z, 146, 14, 116), shade(color, 0.72));
    solid(platformTarget, box(x, -8, z, 144, 3, 114), selected ? '#8bdff3' : shade(color, 1.13));
    solid(platformTarget, box(x, -5, z, 136, 5, 106), selected ? '#93ccdb' : color);

    const blocks = tasks.map((task, index, visible) => {
      const row = Math.floor(index / 3);
      const rowSize = Math.min(3, visible.length - row * 3);
      return {
        task,
        x: x + (index % 3 - (rowSize - 1) / 2) * 39,
        z: z + (row - (Math.ceil(visible.length / 3) - 1) / 2) * 31,
      };
    });
    const highlighted = blocks.find(block => block.task.id === highlightedTaskId);
    if (highlighted) {
      const { x, z } = highlighted;
      ctx.strokeStyle = '#f4fffa';
      ctx.lineWidth = 1.5;
      ctx.stroke(polygon([
        screen([x - 17, 0.5, z - 15]), screen([x + 17, 0.5, z - 15]),
        screen([x + 17, 0.5, z + 15]), screen([x - 17, 0.5, z + 15]),
      ]));
    }
    blocks.sort((a, b) => cameraDepth([a.x, 0, a.z]) - cameraDepth([b.x, 0, b.z]));
    for (const { task, x, z } of blocks) {
      const height = taskHeight(task);
      const color = ROADMAP_TASK_COLORS[task.status];
      const target = { stageId: id, taskId: task.id };
      const highlight = task.id === highlightedTaskId ? '#ffffff' : undefined;
      solid(target, box(x, 0, z, 27, height, 24), color, highlight);
      solid(target, box(x, height, z, 29, 4, 26), shade(color, 1.12), task.dueSoon ? '#ffce70' : highlight);
    }
  }

  for (const { id, title, number, x, z, taskCount, tasks } of positions) {
    const [anchorX, anchorY] = screen([x, 0, z + (cosYaw >= 0 ? 75 : -75)]);
    const maxWidth = Math.min(166, Math.max(64, width / platforms.length - 12));
    ctx.font = '600 12px system-ui, sans-serif';
    const name = Array.from(title);
    let label = `${number} · ${title}`;
    while (name.length > 1 && ctx.measureText(label).width + 20 > maxWidth) {
      name.pop();
      label = `${number} · ${name.join('')}…`;
    }
    const count = taskCount > tasks.length ? `${taskCount} 項 · 顯示 ${tasks.length}` : `${taskCount} 項任務`;
    const labelWidth = Math.max(ctx.measureText(label).width, ctx.measureText(count).width) + 16;
    const labelX = Math.max(labelWidth / 2 + 4, Math.min(width - labelWidth / 2 - 4, anchorX));
    const labelY = Math.max(22, Math.min(height - 22, anchorY));
    const path = new Path2D();
    path.roundRect(labelX - labelWidth / 2, labelY - 18, labelWidth, 36, 8);
    const selected = id === activeId;
    ctx.fillStyle = selected ? '#b1e8fa' : '#1d3450';
    ctx.fill(path);
    ctx.strokeStyle = selected ? '#ddf7ff' : '#52718f';
    ctx.lineWidth = 1;
    ctx.stroke(path);
    ctx.fillStyle = selected ? '#102739' : '#edf6ff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, labelX, labelY - 7);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(count, labelX, labelY + 7);
    hitAreas.push({ stageId: id, path });
  }
  return hitAreas;
}

export function pickRoadmapTarget(canvas: HTMLCanvasElement, hitAreas: HitArea[], x: number, y: number) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.save();
  ctx.resetTransform();
  let target: RoadmapTarget | undefined;
  for (let index = hitAreas.length - 1; index >= 0; index -= 1) {
    const hit = hitAreas[index]!;
    if (!ctx.isPointInPath(hit.path, x, y)) continue;
    target = hit;
    break;
  }
  ctx.restore();
  return target;
}
