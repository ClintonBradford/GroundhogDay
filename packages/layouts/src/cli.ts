// Run a saved layout for a day and report on it: pnpm layout <file.json>
import { readFileSync } from 'node:fs';
import { checkContent, festivalContent, goalsContent, railwayContent, starterContent, treeContent } from '@groundhog/content';
import { describe, fromFile, place, report, type LayoutFile } from './index.ts';

const sets = { starter: starterContent, railway: railwayContent, festival: festivalContent, tree: treeContent, goals: goalsContent };

const [path] = process.argv.slice(2);
if (!path) {
  console.error('Usage: pnpm layout <file.json>');
  process.exit(2);
}
const file = JSON.parse(readFileSync(path, 'utf8')) as LayoutFile;
const set = sets[file.content as keyof typeof sets];
if (!set) throw new Error(`unknown content "${file.content}"`);
const { world, cost, refused } = place(checkContent(set), fromFile(file));
if (refused.length) console.log(`${refused.length} things couldn't be built:\n  ${refused.slice(0, 20).join('\n  ')}`);
console.log(describe(world, report(world), cost));
