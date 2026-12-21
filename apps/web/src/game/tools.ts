export type Tool =
  | { kind: 'inspect' }
  | { kind: 'path'; path: 'dirt' | 'flagstone' }
  | { kind: 'build'; building: string }
  | { kind: 'demolish' };

export const TOOLS: Array<{ key: string; label: string; hint: string; tool: Tool }> = [
  { key: '1', label: 'Inspect', hint: 'Select a building', tool: { kind: 'inspect' } },
  { key: '2', label: 'Dirt track', hint: 'Cheap; 2 hops per tile', tool: { kind: 'path', path: 'dirt' } },
  { key: '3', label: 'Flagstones', hint: 'Fast; 1 hop per tile', tool: { kind: 'path', path: 'flagstone' } },
  { key: '4', label: 'Groundhog hole', hint: 'One groundhog comes out each morning (R to rotate)', tool: { kind: 'build', building: 'home' } },
  { key: '5', label: 'Small workshop', hint: '3 inputs (R to rotate)', tool: { kind: 'build', building: 'workshop_small' } },
  { key: '6', label: 'Large workshop', hint: '5 inputs (R to rotate)', tool: { kind: 'build', building: 'workshop_large' } },
  { key: '7', label: 'Maypole', hint: 'Melts the snow around it to claim new ground', tool: { kind: 'build', building: 'maypole' } },
  {
    key: '8',
    label: 'Demolish',
    hint: 'Click or drag over buildings and paths to remove them, for a full refund (Ctrl+Z undoes)',
    tool: { kind: 'demolish' },
  },
];

export const sameTool = (a: Tool, b: Tool) => JSON.stringify(a) === JSON.stringify(b);
