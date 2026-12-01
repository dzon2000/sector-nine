import type {ChapterIIIRoute} from "./contracts";

export const CHAPTER_V_MISSIONS=["M16","M17"] as const;
export type ChapterVMissionId=typeof CHAPTER_V_MISSIONS[number];
export const CHAPTER_V_BLOCK_TICKS=30;
export const CHAPTER_V_GOALS={
  M16:{blocks:1,gear:5,circuit:6,gap:5},
  M17:{blocks:2,gear:9,circuit:7,gap:4},
} as const;

export interface ChapterVTick {
  tick:number;
  gearProduced:number;
  gearSales:number;
  circuitProduced:number;
  circuitSales:number;
}
export interface ChapterVBlock {
  previousDry:number;
  ticks:ChapterVTick[];
}
export interface ChapterVCompletion {
  id:ChapterVMissionId;
  blocks:ChapterVBlock[];
}
export interface ChapterVActive {
  id:ChapterVMissionId;
  /** Latest failed block still adjacent to the qualifying/partial evidence. */
  lastFailed:ChapterVBlock|null;
  qualifying:ChapterVBlock[];
  ticks:ChapterVTick[];
}
export interface ChapterVState {
  route:ChapterIIIRoute;
  startedAtTick:number;
  completed:ChapterVCompletion[];
  active:ChapterVActive|null;
}

export function summarizeChapterV(ticks:readonly ChapterVTick[],previousDry=0){
  let dry=previousDry;
  const totals={gearProduced:0,gearSales:0,circuitProduced:0,circuitSales:0,gap:0};
  for(const sample of ticks){
    totals.gearProduced+=sample.gearProduced;
    totals.gearSales+=sample.gearSales;
    totals.circuitProduced+=sample.circuitProduced;
    totals.circuitSales+=sample.circuitSales;
    dry=sample.circuitSales>0?0:dry+1;
    totals.gap=Math.max(totals.gap,dry);
  }
  return {...totals,dry};
}

export function chapterVFailures(id:ChapterVMissionId,summary:ReturnType<typeof summarizeChapterV>){
  const goal=CHAPTER_V_GOALS[id];
  return [
    ...(summary.gearProduced<goal.gear?["gearProduction" as const]:[]),
    ...(summary.gearSales<goal.gear?["gearSales" as const]:[]),
    ...(summary.circuitProduced<goal.circuit?["circuitProduction" as const]:[]),
    ...(summary.circuitSales<goal.circuit?["circuitSales" as const]:[]),
    ...(summary.gap>goal.gap?["gap" as const]:[]),
  ];
}

export function latestChapterVBlock(active:ChapterVActive){
  return active.qualifying.at(-1)??active.lastFailed;
}

export function currentChapterVSummary(active:ChapterVActive){
  const last=latestChapterVBlock(active);
  return summarizeChapterV(active.ticks,last?summarizeChapterV(last.ticks,last.previousDry).dry:0);
}
