import type { Task, TaskStatusKey } from '../../types';

type Point3 = [x: number, y: number, z: number];
type Point2 = [x: number, y: number];
type SceneTask = Pick<Task, 'id' | 'status' | 'progress'> & { dueSoon: boolean };
type Platform = { id: string; title: string; number: number; taskCount: number; tasks: SceneTask[] };
type RoadmapTarget = { stageId: string; taskId?: string };
type HitArea = RoadmapTarget & { path: Path2D };
type Camera = { yaw: number; pitch: number; panX: number; panY: number; zoom: number };

type RoadmapPalette = {
  tasks: Record<TaskStatusKey, string>;
  platforms: [string, string, string];
  floor: [string, string, string];
  floorEdge: string;
  floorBase: string;
  grid: [string, string];
  bevel: string;
  routeGlow: string;
  route: string;
  selection: string;
  shadow: string;
  activePlatform: string;
  activeTrim: string;
  highlight: string;
  deadline: string;
  label: [background: string, border: string, text: string];
  activeLabel: [background: string, border: string, text: string];
};

export const ROADMAP_PALETTES: Record<'light' | 'dark', RoadmapPalette> = {
  light: {
    tasks: { backlog: '#7893aa', todo: '#7893aa', inprogress: '#c58b49', review: '#a08ab7', done: '#6fa084', blocked: '#c47582' },
    platforms: ['#92b3bb', '#b3a9c6', '#9dbba9'],
    floor: ['#edf4ee', '#dce9e3', '#e9eef3'],
    floorEdge: '#9ab0a6', floorBase: '#b7c7c0',
    grid: ['rgb(83 119 106 / 17%)', 'rgb(83 119 106 / 32%)'],
    bevel: 'rgb(64 91 82 / 35%)',
    routeGlow: 'rgb(79 143 111 / 21%)', route: '#4e8268', selection: '#568970',
    shadow: 'rgb(47 81 65 / 21%)', activePlatform: '#9bc4af', activeTrim: '#70a58a',
    highlight: '#254f3e', deadline: '#9d601c',
    label: ['#f7fbf8', '#9bb4a9', '#30463d'], activeLabel: ['#d6eee0', '#62977f', '#193d2d'],
  },
  dark: {
    tasks: { backlog: '#a6bed0', todo: '#a6bed0', inprogress: '#f2bf75', review: '#c6a5ed', done: '#8ae0b7', blocked: '#f29599' },
    platforms: ['#599baf', '#8987bd', '#6eaa9b'],
    floor: ['#243650', '#142f46', '#203650'],
    floorEdge: 'rgb(141 185 228 / 46%)', floorBase: '#0a1425',
    grid: ['rgb(153 196 238 / 15%)', 'rgb(153 196 238 / 30%)'],
    bevel: 'rgb(224 241 255 / 34%)',
    routeGlow: 'rgb(105 226 255 / 25%)', route: '#8fe5fa', selection: 'rgb(146 231 252 / 73%)',
    shadow: 'rgb(4 11 24 / 65%)', activePlatform: '#93ccdb', activeTrim: '#8bdff3',
    highlight: '#ffffff', deadline: '#ffce70',
    label: ['#1d3450', '#52718f', '#edf6ff'], activeLabel: ['#b1e8fa', '#ddf7ff', '#102739'],
  },
};

export const ROADMAP_TASKS_PER_PAGE = 9;
const PLATFORM_SPACING = 194;
const ROW_SPACING = 176;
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
  activeId: string | undefined, camera: Camera, palette: RoadmapPalette, highlightedTaskId?: string,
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
  const groundY = -26;
  const columns = platforms.length <= 3
    ? platforms.length
    : Math.min(platforms.length, Math.ceil(Math.sqrt(platforms.length * Math.min(2, width / height))));
  const rows = Math.ceil(platforms.length / columns);
  const extent = (columns - 1) * PLATFORM_SPACING / 2 + 98;
  const groundDepth = rows === 1 ? (columns - 1) * 15 + 96 : (rows - 1) * ROW_SPACING / 2 + 96;
  const focalLength = Math.max(780, Math.hypot(extent, groundDepth) * 2.4);

  function cameraDepth([x, y, z]: Point3) {
    return sinPitch * y + cosPitch * (sinYaw * x + cosYaw * z);
  }

  function project([x, y, z]: Point3): Point2 {
    const depth = sinYaw * x + cosYaw * z;
    const perspective = focalLength / (focalLength - sinPitch * y - cosPitch * depth);
    return [(cosYaw * x - sinYaw * z) * perspective, (sinPitch * depth - cosPitch * y) * perspective];
  }

  const positions = platforms.map((platform, index) => {
    const row = Math.floor(index / columns);
    const step = index % columns;
    // Alternate row directions so consecutive stages remain adjacent at row turns.
    const column = row % 2 === 0 ? step : columns - 1 - step;
    return {
      ...platform,
      x: (column - (columns - 1) / 2) * PLATFORM_SPACING,
      z: rows === 1 ? (column - (columns - 1) / 2) * -30 : ((rows - 1) / 2 - row) * ROW_SPACING,
    };
  });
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
  const fitScale = Math.min((width - 38) / (right - left), (height - 28) / (bottom - top), 2.1);
  const scale = fitScale * camera.zoom;

  function screen(point: Point3): Point2 {
    const [x, y] = project(point);
    return [
      width / 2 + (x - (left + right) / 2) * scale + camera.panX,
      height / 2 + (y - (top + bottom) / 2) * scale + camera.panY,
    ];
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
      ctx!.strokeStyle = edge ?? palette.bevel;
      ctx!.lineWidth = edge ? 1.6 : 0.8;
      ctx!.fill(path);
      ctx!.stroke(path);
      hitAreas.push({ ...target, path });
    }
  }

  const floor = groundOutline.map(([x, z]) => screen([x, groundY, z]));
  const floorPath = polygon(floor);
  const floorLight = ctx.createLinearGradient(0, height * 0.12, width, height * 0.93);
  floorLight.addColorStop(0, palette.floor[0]);
  floorLight.addColorStop(0.53, palette.floor[1]);
  floorLight.addColorStop(1, palette.floor[2]);
  ctx.fillStyle = palette.floorBase;
  ctx.fill(polygon(groundOutline.map(([x, z]) => screen([x, groundY - 6, z]))));
  ctx.fillStyle = floorLight;
  ctx.fill(floorPath);
  ctx.strokeStyle = palette.floorEdge;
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
    ctx.strokeStyle = palette.grid[spacing === 20 ? 0 : 1];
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
    ctx.strokeStyle = palette.routeGlow;
    ctx.lineWidth = Math.max(4, scale * 7);
    ctx.stroke();
    ctx.strokeStyle = palette.route;
    ctx.lineWidth = Math.max(1.3, scale * 2);
    ctx.stroke();

    // Mark the direction between consecutive stages on the floor plane.
    for (let index = 1; index < positions.length; index += 1) {
      const previous = positions[index - 1]!;
      const next = positions[index]!;
      const x = (previous.x + next.x) / 2;
      const z = (previous.z + next.z) / 2;
      const length = Math.hypot(next.x - previous.x, next.z - previous.z);
      const dx = (next.x - previous.x) / length;
      const dz = (next.z - previous.z) / length;
      ctx.beginPath();
      ctx.moveTo(...screen([x - 7 * dx + 7 * dz, groundY + 1, z - 7 * dz - 7 * dx]));
      ctx.lineTo(...screen([x + 3 * dx, groundY + 1, z + 3 * dz]));
      ctx.lineTo(...screen([x - 7 * dx - 7 * dz, groundY + 1, z - 7 * dz + 7 * dx]));
      ctx.stroke();
    }
  }

  positions.sort((a, b) => cameraDepth([a.x, 0, a.z]) - cameraDepth([b.x, 0, b.z]));
  for (const { id, number, x, z, tasks } of positions) {
    const selected = id === activeId;
    const color = palette.platforms[(number - 1) % palette.platforms.length]!;
    if (selected) {
      ctx.strokeStyle = palette.selection;
      ctx.lineWidth = 1.25;
      ctx.stroke(polygon([
        screen([x - 82, groundY, z - 67]), screen([x + 82, groundY, z - 67]),
        screen([x + 82, groundY, z + 67]), screen([x - 82, groundY, z + 67]),
      ]));
    }
    ctx.fillStyle = palette.shadow;
    ctx.fill(polygon([
      [x - 72, groundY, z - 54], [x + 83, groundY, z - 54],
      [x + 83, groundY, z + 66], [x - 72, groundY, z + 66],
    ].map(point => screen(point as Point3))));
    const platformTarget = { stageId: id };
    solid(platformTarget, box(x, -22, z, 146, 14, 116), shade(color, 0.72));
    solid(platformTarget, box(x, -8, z, 144, 3, 114), selected ? palette.activeTrim : shade(color, 1.13));
    solid(platformTarget, box(x, -5, z, 136, 5, 106), selected ? palette.activePlatform : color);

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
      ctx.strokeStyle = palette.highlight;
      ctx.lineWidth = 1.5;
      ctx.stroke(polygon([
        screen([x - 17, 0.5, z - 15]), screen([x + 17, 0.5, z - 15]),
        screen([x + 17, 0.5, z + 15]), screen([x - 17, 0.5, z + 15]),
      ]));
    }
    blocks.sort((a, b) => cameraDepth([a.x, 0, a.z]) - cameraDepth([b.x, 0, b.z]));
    for (const { task, x, z } of blocks) {
      const height = taskHeight(task);
      const color = palette.tasks[task.status];
      const target = { stageId: id, taskId: task.id };
      const highlight = task.id === highlightedTaskId ? palette.highlight : undefined;
      solid(target, box(x, 0, z, 27, height, 24), color, highlight);
      solid(target, box(x, height, z, 29, 4, 26), shade(color, 1.12), task.dueSoon ? palette.deadline : highlight);
    }
  }

  const maxWidth = Math.min(166, width / columns - 12, Math.max(64, scale * 146));
  const compact = maxWidth < 80;
  for (const { id, title, number, x, z, taskCount, tasks } of positions) {
    const [labelX, labelY] = screen([x, 0, z + (cosYaw >= 0 ? 75 : -75)]);
    ctx.font = '600 12px system-ui, sans-serif';
    const name = Array.from(title);
    let label = compact ? String(number) : `${number} · ${title}`;
    while (!compact && name.length > 1 && ctx.measureText(label).width + 20 > maxWidth) {
      name.pop();
      label = `${number} · ${name.join('')}…`;
    }
    const count = compact ? '' : taskCount > tasks.length ? `${taskCount} 項 · 顯示 ${tasks.length}` : `${taskCount} 項任務`;
    const labelWidth = Math.max(ctx.measureText(label).width, ctx.measureText(count).width) + 16;
    const labelHeight = compact ? 22 : 36;
    const path = new Path2D();
    path.roundRect(labelX - labelWidth / 2, labelY - labelHeight / 2, labelWidth, labelHeight, 8);
    const [labelBackground, labelBorder, labelText] = id === activeId ? palette.activeLabel : palette.label;
    ctx.fillStyle = labelBackground;
    ctx.fill(path);
    ctx.strokeStyle = labelBorder;
    ctx.lineWidth = 1;
    ctx.stroke(path);
    ctx.fillStyle = labelText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, labelX, labelY - (compact ? 0 : 7));
    if (count) {
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillText(count, labelX, labelY + 7);
    }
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
