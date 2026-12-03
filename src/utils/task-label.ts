export function taskLabel(id: string): string {
  return id.startsWith('task_') ? `TF-${id.slice(5, 11).toUpperCase()}` : id;
}
