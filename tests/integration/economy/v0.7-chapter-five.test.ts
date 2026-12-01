import {describe,expect,it} from "vitest";
import {beginChapterV,recordChapterVTick} from "../../../src/game/chapterFive";
import independent from "../../../src/game/checkpoints/iv-independent.json";
import corporate from "../../../src/game/checkpoints/iv-corporate.json";
import independentV from "../../../src/game/checkpoints/v-independent.json";
import corporateV from "../../../src/game/checkpoints/v-corporate.json";
import {CHAPTER_V_GOALS,currentChapterVSummary,summarizeChapterV,type ChapterVTick} from "../../../src/domain/chapterFive";
import {createGame,ITEMS,stockOnHand,type GameState} from "../../../src/domain/model";
import {setPause,place,remove,face} from "../../../src/game/commands";
import {availableTransmissions} from "../../../src/game/chapterNarrative";
import {validateSave} from "../../../src/persistence/indexedDb";
import {runTicks,tick} from "../../../src/simulation/engine";
import {validateChapterCheckpoint} from "../../../src/persistence/chapterPlaytest";
import {startPlaytest,advancePlaytest,finishPlaytest,resumePlaytest,buildPlaytestReport,isPlaytestSession} from "../../../src/ui/playtest";
import {assess,candidates,type Sample} from "./v0.7-isolation-probe";
import {replayPaidPostM15} from "./paid-chapter-four";

const restore=(state:GameState)=>validateSave(JSON.parse(JSON.stringify(state)));
const routes=[["independent",independent,independentV],["corporate",corporate,corporateV]] as const;

function convertBranch(state:GameState):GameState{
  const old=state.entities.find(entity=>entity.x===3&&entity.y===4)!;
  const removed=remove(state,old.id,true);
  expect(removed.ok).toBe(true);
  const placed=place(removed.state,"assembler",3,4,"W");
  expect(placed.ok).toBe(true);
  expect(placed.state.balanceCents-state.balanceCents).toBe(500);
  return placed.state;
}

function physicalRun(start:GameState,ticks:number){
  const samples:Sample[]=[];
  let state=start;
  for(let elapsed=0;elapsed<ticks;elapsed++){
    const before=state;
    state=tick(before);
    const terminal=state.diagnostics!.samples.at(-1)!.terminalSales;
    const ledger=state.materialLedger!;
    const prior=before.materialLedger!;
    samples.push({tick:state.tick,gearMade:ledger.gear.produced-prior.gear.produced,
      circuitMade:ledger.circuit.produced-prior.circuit.produced,gearSold:terminal.gear,circuitSold:terminal.circuit});
  }
  const stock=stockOnHand(state.entities);
  for(const item of ITEMS){
    const {opening,produced,consumed,sold,demolished,burned}=state.materialLedger![item];
    expect(opening+produced-consumed-sold-demolished-burned).toBe(stock[item]);
  }
  expect(state.balanceCents-start.balanceCents).toBe(state.totalRevenueCents!-start.totalRevenueCents!-
    (state.totalCostCents!-start.totalCostCents!));
  return {state,samples};
}

describe("Chapter V paid campaign progression",()=>{
  it.each(routes)(
    "starts a fresh %s M16, holds two full blocks in M17 and archives once",
    (route,fixture,bundledV)=>{
      const previous=validateSave(fixture);
      expect(beginChapterV(previous).ok).toBe(false);
      const paid=replayPaidPostM15(previous);
      const handoff=validateChapterCheckpoint(`v-${route}`,bundledV);
      expect(handoff.game).toEqual(setPause(paid,true));
      expect(handoff.origin).toEqual({kind:"chapter-playtest",checkpointId:`v-${route}`,chapter:"V",
        checkpointTick:paid.tick,recipientRoute:route,startingMission:"M16"});
      expect(()=>validateChapterCheckpoint(`v-${route==="independent"?"corporate":"independent"}`,bundledV)).toThrow(/handoff/);
      expect(()=>validateChapterCheckpoint(`v-${route}`,paid)).toThrow(/handoff/);
      expect(()=>validateChapterCheckpoint(`v-${route}`,setPause(runTicks(paid,1),true))).toThrow(/handoff/);
      const started=beginChapterV(paid);
      expect(started.ok).toBe(true);
      expect(beginChapterV(started.state).ok).toBe(false);
      expect(started.state.chapterV?.route).toBe(route);
      expect(started.state.chapterV?.active?.id).toBe("M16");
      expect(availableTransmissions(started.state)).toContain(`isolation-log-${route}`);
      const paused=setPause(started.state,true);
      expect(tick(restore(paused))).toEqual(paused);
      const session=startPlaytest(handoff.game,1000,"a".repeat(40),1,false,handoff.origin);
      const recordedStart=advancePlaytest(session,started.state,2000);
      const m16Trace=physicalRun(started.state,30);
      expect(assess(m16Trace.samples,candidates.m16).completedAt).toBe(paid.tick+30);
      const beforeM17=runTicks(started.state,29);
      expect(beforeM17.chapterV?.active).toMatchObject({id:"M16",ticks:Array(29).fill(expect.anything())});
      const m17=tick(restore(beforeM17));
      expect(m17).toEqual(tick(beforeM17));
      expect(m17).toEqual(m16Trace.state);
      expect(m17.chapterV?.active).toMatchObject({id:"M17",lastFailed:null,qualifying:[],ticks:[]});
      expect(availableTransmissions(m17)).toContain("isolation-log-operator");
      expect(availableTransmissions(m17)).not.toContain("isolation-log-recovered");
      const untouched=runTicks(m17,210);
      expect(untouched.chapterV?.active?.id).toBe("M17");
      const converted=convertBranch(m17);
      const m17Trace=physicalRun(converted,90);
      expect(assess(m17Trace.samples,candidates.recommended).completedAt).toBe(paid.tick+120);
      const oneBlock=runTicks(converted,60);
      expect(restore(oneBlock).chapterV?.active?.qualifying).toHaveLength(1);
      expect(oneBlock.chapterV?.active?.lastFailed).not.toBeNull();
      const oneShort=runTicks(restore(oneBlock),29);
      expect(oneShort.chapterV?.active?.id).toBe("M17");
      const finished=tick(restore(oneShort));
      expect(finished).toEqual(tick(oneShort));
      expect(finished.tick).toBe(paid.tick+120);
      expect(finished).toEqual(m17Trace.state);
      expect(finished.chapterV?.active).toBeNull();
      expect(availableTransmissions(finished).filter(id=>id==="isolation-log-recovered")).toHaveLength(1);
      const aged=restore(runTicks(finished,70));
      expect(aged.chapterV).toEqual(finished.chapterV);
      expect(availableTransmissions(aged)).toEqual(availableTransmissions(finished));
      expect(beginChapterV(aged).ok).toBe(false);
      const beforeFinal=advancePlaytest(recordedStart,m17,3000);
      const finalRecord=advancePlaytest(beforeFinal,finished,4000);
      const expectedEvents=[
        {type:"stage_started",mission:"M16",tick:paid.tick,route,elapsedMs:1000},
        {type:"stage_completed",mission:"M16",tick:m17.tick,route,elapsedMs:2000},
        {type:"stage_started",mission:"M17",tick:m17.tick,route,elapsedMs:2000},
        {type:"stage_completed",mission:"M17",tick:finished.tick,route,elapsedMs:3000},
      ];
      expect(isPlaytestSession(finalRecord)).toBe(true);
      expect(buildPlaytestReport(finalRecord)).toMatchObject({
        buildCommit:"a".repeat(40),sessionOrigin:handoff.origin,chapterVTransitions:expectedEvents,missionTransitions:[],
      });
      const rolledBack=resumePlaytest(finalRecord,oneShort,5000);
      expect(rolledBack.chapterVTransitions).toEqual(expectedEvents.slice(0,3));
      expect(advancePlaytest(rolledBack,finished,6000).chapterVTransitions?.at(-1))
        .toMatchObject({type:"stage_completed",mission:"M17",tick:finished.tick,route});
      const stopped=finishPlaytest(finalRecord,finished,4000);
      expect(resumePlaytest(stopped,oneShort,5000).chapterVTransitions).toEqual(expectedEvents);

      const corruptions:((state:GameState)=>void)[]=[
        state=>{state.chapterV!.route=route==="independent"?"corporate":"independent";},
        state=>{state.chapterV!.startedAtTick--;},
        state=>{state.chapterV!.active!.qualifying[0].previousDry++;},
        state=>{state.chapterV!.active!.ticks[0].gearSales=2;},
        state=>{state.chapterV!.active!.ticks[0].gearProduced++;},
        state=>{state.diagnostics!.samples.at(-1)!.terminalSales.coal=2;},
        state=>{delete state.chapterV;},
      ];
      for(const corrupt of corruptions){
        const save=structuredClone(oneShort);
        corrupt(save);
        expect(()=>restore(save)).toThrow(/Chapter V/);
      }
      const agedMalformed=structuredClone(aged);
      agedMalformed.chapterV!.completed[1].blocks.reverse();
      expect(()=>restore(agedMalformed)).toThrow(/Chapter V/);
    },
    30_000,
  );
});

describe("Chapter V fixed-block evidence",()=>{
  it("carries a dry run across blocks and resets correctly after an opening sale",()=>{
    let state=createGame();
    state.paused=false;
    state.chapterV={route:"independent",startedAtTick:0,completed:[],
      active:{id:"M17",lastFailed:null,qualifying:[],ticks:[]}};
    for(let index=1;index<=150;index++){
      const circuitSales=Number(index%2===1&&![29,31].includes(index));
      const sample:ChapterVTick={tick:index,gearProduced:Number(index%2===0),gearSales:Number(index%2===0),
        circuitProduced:Number(index%2===1),circuitSales};
      state.tick=index;
      recordChapterVTick(state,sample);
      if(index===1){
        recordChapterVTick(state,sample);
        expect(state.chapterV.active?.ticks).toHaveLength(1);
      }
      if(index===30)expect(state.chapterV.active?.qualifying).toHaveLength(1);
      if(index===32)expect(currentChapterVSummary(state.chapterV.active!).gap).toBe(5);
      if(index===60){
        const failed=state.chapterV.active?.lastFailed;
        expect(state.chapterV.active?.qualifying).toHaveLength(0);
        expect(failed?.previousDry).toBe(3);
        expect(summarizeChapterV(failed!.ticks,failed!.previousDry).gap).toBe(5);
      }
      if(index===119)expect(state.chapterV.active?.qualifying).toHaveLength(1);
      if(index===120)expect(state.chapterV.active).toBeNull();
    }
    const firstSale:ChapterVTick={tick:31,gearProduced:0,gearSales:0,circuitProduced:1,circuitSales:1};
    expect(summarizeChapterV([firstSale],30)).toMatchObject({gap:0,dry:0});
  });

  it("accepts a prepared layout and recovers drained one-sided faults",()=>{
    const paid=validateSave(independentV);
    const prepared=runTicks(setPause(convertBranch(paid),false),60);
    const started=beginChapterV(prepared).state;
    expect(runTicks(started,89).chapterV?.active?.id).toBe("M17");
    const finished=runTicks(started,90);
    expect(finished.chapterV?.active).toBeNull();
    expect(finished.chapterV?.completed.map(completion=>completion.blocks.length)).toEqual([1,2]);
    const m17=runTicks(started,30);
    const faults=[
      {x:1,y:7,blocked:"E",restored:"N",product:"gear"},
      {x:9,y:5,blocked:"N",restored:"E",product:"circuit"},
    ] as const;
    for(const fault of faults){
      const branch=m17.entities.find(entity=>entity.x===fault.x&&entity.y===fault.y)!;
      const stalled=physicalRun(face(m17,branch.id,fault.blocked).state,180);
      expect(assess(stalled.samples,candidates.recommended).completedAt).toBeNull();
      const resumed=restore(stalled.state);
      const failed=resumed.chapterV?.active?.lastFailed;
      expect(failed).not.toBeNull();
      const summary=summarizeChapterV(failed!.ticks,failed!.previousDry);
      if(fault.product==="gear"){
        expect(summary.gearSales).toBeLessThan(CHAPTER_V_GOALS.M17.gear);
        expect(summary.circuitSales).toBeGreaterThanOrEqual(CHAPTER_V_GOALS.M17.circuit);
      }else{
        expect(summary.circuitSales).toBe(0);
        expect(summary.dry).toBeGreaterThan(60);
        expect(summary.gearSales).toBeGreaterThanOrEqual(CHAPTER_V_GOALS.M17.gear);
      }
      const repaired=physicalRun(face(resumed,branch.id,fault.restored).state,120);
      const oracle=assess([...stalled.samples,...repaired.samples],candidates.recommended);
      expect(oracle.completedAt).not.toBeNull();
      expect(repaired.state.chapterV?.active).toBeNull();
      expect(repaired.state.chapterV!.completed[1].blocks.at(-1)!.ticks.at(-1)!.tick).toBe(oracle.completedAt);
    }
  }, 30_000);
});
