import {describe,expect,it,vi} from "vitest";
import {validateSave} from "../../../src/persistence/indexedDb";
import {validateCorridor,type CorridorConfig} from "../../../src/domain/corridor";
import {DEFINITIONS,ITEMS,stockOnHand,type GameState} from "../../../src/domain/model";
import {place,remove,setPause,type CommandResult} from "../../../src/game/commands";
import {runTicks,tick} from "../../../src/simulation/engine";
import {createSimulationClock,type SimulationSpeed} from "../../../src/ui/simulationClock";
import independent from "../../../src/game/checkpoints/iv-independent.json";
import corporate from "../../../src/game/checkpoints/iv-corporate.json";
import {replayPaidPostM15} from "./paid-chapter-four";

const corridor:CorridorConfig={entrance:{x:0,y:11},cells:[{x:0,y:11},{x:0,y:10},{x:0,y:9},{x:0,y:8}],
  endpoints:[{id:"gear-service",x:0,y:8,requiredKind:"assembler"}]};
const recoveryCorridor:CorridorConfig={entrance:{x:0,y:11},cells:[{x:0,y:11},{x:0,y:10},{x:0,y:9},{x:0,y:8},{x:0,y:7},{x:0,y:6},{x:1,y:6}],
  endpoints:[{id:"lower-gear-service",x:1,y:6,requiredKind:"assembler"}]};
const replay=(checkpoint:unknown)=>replayPaidPostM15(validateSave(checkpoint));
const apply=(result:CommandResult):GameState=>{if(!result.ok)throw new Error(result.message);return result.state;};

function mixedLayout(source:GameState){
  // Synthetic human-like dogleg: legally add two conveyors to join the lower assembler feed.
  const first=apply(place(source,"conveyor",2,8,"N"));
  const second=apply(place(first,"conveyor",2,7,"W"));
  expect(second.balanceCents).toBe(source.balanceCents-2*DEFINITIONS.conveyor.price);
  return second;
}
function convertGearBranch(source:GameState){
  const old=source.entities.find(e=>e.x===3&&e.y===4)!;
  const removed=apply(remove(source,old.id,true));
  const converted=apply(place(removed,"assembler",3,4,"W"));
  return {state:converted,refundCents:removed.balanceCents-source.balanceCents,
    capitalCents:converted.balanceCents-removed.balanceCents};
}
function physicalTrace(start:GameState,ticks:number){
  let state=start;
  const rows=[];
  let cashFloor=state.balanceCents;
  for(let i=0;i<ticks;i++){
    const before=state;state=tick(before);
    const diagnostic=state.diagnostics!.samples.at(-1)!;
    const sales=diagnostic.terminalSales;
    const power=state.power?.history.at(-1);
    rows.push({tick:state.tick,gearMade:state.materialLedger!.gear.produced-before.materialLedger!.gear.produced,
      circuitMade:state.materialLedger!.circuit.produced-before.materialLedger!.circuit.produced,
      gearSold:sales.gear,circuitSold:sales.circuit,revenueCents:state.lastEvent.revenueCents,
      costCents:state.lastEvent.costCents,powerCovered:power?.demandCovered??false,
      powerDemand:power?.demand??0,powerServed:power?.served??0,powerUnpowered:power?.unpoweredProcessingTicks??0});
    cashFloor=Math.min(cashFloor,state.balanceCents);
  }
  const stock=stockOnHand(state.entities);
  for(const item of ITEMS){const l=state.materialLedger![item];expect(l.opening+l.produced-l.consumed-l.sold-l.demolished-l.burned).toBe(stock[item]);}
  expect(state.balanceCents-start.balanceCents).toBe(state.totalRevenueCents!-start.totalRevenueCents!-(state.totalCostCents!-start.totalCostCents!));
  return {state,rows,cashFloor};
}
function stageEvidence(rows:ReturnType<typeof physicalTrace>["rows"]){
  return Array.from({length:rows.length/30},(_,stage)=>{
    const selected=rows.slice(stage*30,(stage+1)*30);
    return {startTick:selected[0].tick,endTick:selected.at(-1)!.tick,
      gearMade:selected.reduce((n,r)=>n+r.gearMade,0),gearSold:selected.reduce((n,r)=>n+r.gearSold,0),
      circuitMade:selected.reduce((n,r)=>n+r.circuitMade,0),circuitSold:selected.reduce((n,r)=>n+r.circuitSold,0),
      operatingProfitCents:selected.reduce((n,r)=>n+r.revenueCents-r.costCents,0),
      powerCoverage:selected.filter(r=>r.powerCovered).length/selected.length,
      positiveDemandTicks:selected.filter(r=>r.powerDemand>0).length,
      unpoweredProcessingTicks:selected.reduce((n,r)=>n+r.powerUnpowered,0)};
  });
}
function meetsM19Candidate(stage:ReturnType<typeof stageEvidence>[number]){
  return stage.gearMade>=9&&stage.gearSold>=9&&stage.circuitMade>=7&&stage.circuitSold>=7&&
    stage.operatingProfitCents>=30000&&stage.powerCoverage===1&&stage.positiveDemandTicks>0&&stage.unpoweredProcessingTicks===0;
}
function meetsCandidateBlock(rows:ReturnType<typeof physicalTrace>["rows"],access:readonly boolean[],kind:"m18"|"m19"|"m20_gear"|"m20_circuit"|"m20_stable"){
  if(rows.length!==30||access.length!==30||rows.some((row,i)=>i>0&&row.tick!==rows[i-1].tick+1))return false;
  if(access.some(valid=>!valid))return false;
  const stage=stageEvidence(rows)[0];
  if(kind==="m18")return stage.gearMade>=5&&stage.gearSold>=5&&stage.circuitMade>=6&&stage.circuitSold>=6;
  if(kind==="m19")return meetsM19Candidate(stage);
  if(kind==="m20_gear")return stage.gearMade>=5&&stage.gearSold>=5;
  if(kind==="m20_circuit")return stage.circuitMade>=6&&stage.circuitSold>=6;
  return stage.gearMade>=5&&stage.circuitMade>=6&&stage.operatingProfitCents>=30000&&stage.powerCoverage===1&&
    stage.positiveDemandTicks>0&&stage.unpoweredProcessingTicks===0;
}
function pacedTrace(start:GameState,ticks:number,speed:SimulationSpeed){
  let state=start;const rows:ReturnType<typeof physicalTrace>["rows"]=[];
  const step=()=>{const before=state;state=tick(before);const sample=state.diagnostics!.samples.at(-1)!;
    const power=state.power?.history.at(-1);rows.push({tick:state.tick,
      gearMade:state.materialLedger!.gear.produced-before.materialLedger!.gear.produced,
      circuitMade:state.materialLedger!.circuit.produced-before.materialLedger!.circuit.produced,
      gearSold:sample.terminalSales.gear,circuitSold:sample.terminalSales.circuit,
      revenueCents:state.lastEvent.revenueCents,costCents:state.lastEvent.costCents,powerCovered:power?.demandCovered??false,
      powerDemand:power?.demand??0,powerServed:power?.served??0,powerUnpowered:power?.unpoweredProcessingTicks??0});};
  vi.useFakeTimers();const clock=createSimulationClock(step);
  try{clock.update(true,speed);for(let n=0;n<ticks;n++)vi.advanceTimersToNextTimer();clock.update(false,speed);}
  finally{clock.dispose();vi.useRealTimers();}
  return {state,rows};
}

describe("v0.8 WP4 paid access candidate probe",()=>{
  it("rejects M19 and M20 stable blocks without known positive-demand, fully served power evidence",()=>{
    const zeroDemand=Array.from({length:30},(_,i)=>({tick:i,gearMade:1,gearSold:1,circuitMade:1,circuitSold:1,
      revenueCents:1000,costCents:0,powerCovered:true,powerDemand:0,powerServed:0,powerUnpowered:0}));
    expect(meetsCandidateBlock(zeroDemand,Array(30).fill(true),"m19")).toBe(false);
    expect(meetsCandidateBlock(zeroDemand,Array(30).fill(true),"m20_stable")).toBe(false);
    const positiveDemand=zeroDemand.map(row=>({...row,powerDemand:1,powerServed:1}));
    expect(meetsCandidateBlock(positiveDemand,Array(30).fill(true),"m19")).toBe(true);
    expect(meetsCandidateBlock(positiveDemand,Array(30).fill(true),"m20_stable")).toBe(true);
    const noStageThreeProduction=positiveDemand.map(row=>({...row,gearMade:0,circuitMade:0}));
    expect(meetsCandidateBlock(noStageThreeProduction,Array(30).fill(true),"m20_stable")).toBe(false);
    const missingPower=positiveDemand.map(row=>({...row,powerCovered:false,powerServed:0}));
    expect(meetsCandidateBlock(missingPower,Array(30).fill(true),"m19")).toBe(false);
    expect(meetsCandidateBlock(missingPower,Array(30).fill(true),"m20_stable")).toBe(false);
    const deniedRequester=positiveDemand.map((row,index)=>({...row,powerUnpowered:index===0?1:0}));
    expect(meetsCandidateBlock(deniedRequester,Array(30).fill(true),"m19")).toBe(false);
    expect(meetsCandidateBlock(deniedRequester,Array(30).fill(true),"m20_stable")).toBe(false);
  });
  it("keeps both paid M17 layouts reachable and identifies occupied, disconnected, and diagonal candidates",()=>{
    for(const source of [independent,corporate]){
      const state=replay(source);
      expect(state.chapterIV?.activeId).toBeNull();
      expect(validateCorridor(state,corridor)).toMatchObject({valid:true,blockedCells:[],unreachableEndpointIds:[],missingEndpointIds:[]});
      const occupied={...corridor,cells:[...corridor.cells,{x:1,y:8}],endpoints:[...corridor.endpoints]};
      expect(validateCorridor(state,occupied).blockedCells).toContainEqual({x:1,y:8});
      const disconnected={...corridor,cells:[{x:0,y:11},{x:0,y:9},{x:0,y:8}]};
      expect(validateCorridor(state,disconnected).valid).toBe(false);
      const diagonal={...corridor,cells:[{x:0,y:11},{x:1,y:10},{x:0,y:9},{x:0,y:8}]};
      expect(validateCorridor(state,diagonal).valid).toBe(false);
      expect(validateCorridor(state,recoveryCorridor).blockedCells).toContainEqual({x:1,y:6});
      const blockingBelt=state.entities.find(e=>e.x===1&&e.y===6)!;
      const cleared=apply(remove(state,blockingBelt.id,true));
      expect(cleared.balanceCents-state.balanceCents).toBe(Math.floor(DEFINITIONS.conveyor.price*0.75));
      expect(validateCorridor(cleared,recoveryCorridor).valid).toBe(true);
    }
  },60_000);
  it("measures paid routes and a labeled mixed layout with stage-local physical and operating evidence",()=>{
    for(const [route,source] of [["independent",independent],["corporate",corporate]] as const){
      const paid=replay(source);
      const preparedTrace=physicalTrace(paid,90);
      const mixed=mixedLayout(paid);
      const trace=physicalTrace(mixed,90);
      const stages=stageEvidence(trace.rows);
      expect(stageEvidence(preparedTrace.rows)).toEqual(stages);
      expect(stages.map(s=>s.endTick-s.startTick+1)).toEqual([30,30,30]);
      expect(stages[1].startTick).toBe(stages[0].endTick+1);
      expect(stages[2].startTick).toBe(stages[1].endTick+1);
      expect(stages.every(s=>Number.isInteger(s.operatingProfitCents))).toBe(true);
      expect(stages.every(s=>s.powerCoverage>=0&&s.powerCoverage<=1)).toBe(true);
      const allAccess=Array(90).fill(true);
      expect(meetsCandidateBlock(trace.rows.slice(0,30),allAccess.slice(0,30),"m18")).toBe(true);
      expect(meetsCandidateBlock(trace.rows.slice(0,30),allAccess.slice(0,30),"m19")).toBe(false);
      expect(meetsCandidateBlock(trace.rows.slice(0,30),[...Array(29).fill(true),false],"m18")).toBe(false);
      const interruptedAccess=[...Array(15).fill(true),false,...Array(14).fill(true)];
      expect(meetsCandidateBlock(trace.rows.slice(0,30),interruptedAccess,"m18")).toBe(false);
      const requalified=trace.rows.slice(30,60);
      expect(meetsCandidateBlock(requalified,Array(30).fill(true),"m18")).toBe(true);
      expect([
        meetsCandidateBlock(trace.rows.slice(0,30),allAccess.slice(0,30),"m20_gear"),
        meetsCandidateBlock(trace.rows.slice(30,60),allAccess.slice(30,60),"m20_circuit"),
        meetsCandidateBlock(trace.rows.slice(60,90),allAccess.slice(60,90),"m20_stable"),
      ]).toEqual([true,true,true]);
      const obstruction={...corridor,cells:[...corridor.cells,{x:1,y:8}]};
      expect(validateCorridor(trace.state,obstruction).valid).toBe(false);
      // Recovery reroutes the proposed protected set around the occupied target tile.
      expect(validateCorridor(trace.state,corridor).valid).toBe(true);
      const uninterrupted=physicalTrace(mixed,90);
      expect(uninterrupted.rows).toEqual(trace.rows);
      const restored=validateSave(JSON.parse(JSON.stringify(mixed)));
      expect(physicalTrace(restored,90).state).toEqual(trace.state);
      const boundaryState=runTicks(mixed,30);
      const restoredBoundary=validateSave(JSON.parse(JSON.stringify(boundaryState)));
      expect(runTicks(restoredBoundary,60)).toEqual(trace.state);
      const oneX=pacedTrace(mixed,90,1),twoX=pacedTrace(mixed,90,2);
      expect(twoX.rows).toEqual(oneX.rows);expect(twoX.state).toEqual(oneX.state);
      expect(tick(setPause(trace.state,true))).toEqual(setPause(trace.state,true));
      const adapted=convertGearBranch(mixed);
      const adaptedTrace=physicalTrace(adapted.state,90);
      const adaptedStages=stageEvidence(adaptedTrace.rows);
      expect(adapted.refundCents).toBe(13500);expect(adapted.capitalCents).toBe(-13000);
      const generator=adapted.state.entities.find(e=>e.kind==="coal_generator")!;
      const unpowered=physicalTrace(apply(remove(adapted.state,generator.id,true)),30);
      expect(unpowered.rows.some(row=>row.powerDemand>0&&!row.powerCovered)).toBe(true);
      expect(meetsCandidateBlock(unpowered.rows,Array(30).fill(true),"m20_stable")).toBe(false);
      const repairedGenerator=apply(place(unpowered.state,"coal_generator",generator.x,generator.y,generator.direction));
      expect(repairedGenerator.balanceCents-unpowered.state.balanceCents).toBe(-DEFINITIONS.coal_generator.price);
      const recovered=physicalTrace(validateSave(JSON.parse(JSON.stringify(repairedGenerator))),60);
      expect(recovered.rows.some(row=>row.powerDemand>0&&!row.powerCovered)).toBe(true);
      expect(recovered.rows.slice(1).some(row=>row.powerDemand>0&&row.powerCovered)).toBe(true);
      expect(stages.every(stage=>!meetsM19Candidate(stage))).toBe(true);
      expect(adaptedStages.slice(0,1).every(stage=>!meetsM19Candidate(stage))).toBe(true);
      expect(adaptedStages.slice(1).every(meetsM19Candidate)).toBe(true);
      expect(adaptedStages[1].startTick).toBe(adaptedStages[0].endTick+1);
      // Oracle-only cost perturbation isolates a profit gate while preserving item and power events.
      const profitFault=adaptedTrace.rows.slice(30,60).map(row=>({...row,costCents:row.revenueCents+1}));
      expect(profitFault.every(row=>row.powerCovered)).toBe(true);
      expect(meetsCandidateBlock(profitFault,Array(30).fill(true),"m19")).toBe(false);
      expect(meetsCandidateBlock(adaptedTrace.rows.slice(30,60),Array(30).fill(true),"m19")).toBe(true);
      // Carried production from earlier stages cannot qualify a stage with no fresh gear events.
      const noFreshFinalStage=adaptedTrace.rows.map((row,index)=>index>=60?{...row,gearMade:0}:row);
      const isolated=stageEvidence(noFreshFinalStage);
      expect(isolated[0].gearMade+isolated[1].gearMade).toBeGreaterThan(0);
      expect(isolated[2].gearMade).toBe(0);
      expect(meetsM19Candidate(isolated[2])).toBe(false);
      console.info("V08-WP4-TRACE "+JSON.stringify({route,preparedStages:stageEvidence(preparedTrace.rows),mixedLayout:true,capitalCents:2*DEFINITIONS.conveyor.price,
        handoffCashCents:paid.balanceCents,preparedCashFloorCents:trace.cashFloor,endingCashCents:trace.state.balanceCents,stages,
        adapted:{refundCents:adapted.refundCents,capitalCents:adapted.capitalCents,
          cashFloorCents:adaptedTrace.cashFloor,endingCashCents:adaptedTrace.state.balanceCents,stages:adaptedStages,
          unpoweredTicks:unpowered.rows.filter(r=>r.powerDemand>0&&!r.powerCovered).length,
          recoveredCoveredTicks:recovered.rows.filter(r=>r.powerDemand>0&&r.powerCovered).length,
          firstRecoveredTick:recovered.rows.find(r=>r.powerDemand>0&&r.powerCovered)?.tick},
        saveRestoreEqual:true,stageBoundaryRestoreEqual:true,pauseStable:true,oneXTwoXEqual:true,accessRecovery:true}));
    }
  },120_000);
  it("shows corridor validation loss does not alter physical output in the current engine",()=>{
    for(const source of [independent,corporate]){
      const paid=replay(source);
      const baseline=physicalTrace(paid,30);
      const obstruction=apply(place(paid,"conveyor",0,10,"N"));
      const blocked={...corridor,cells:[...corridor.cells]};
      expect(validateCorridor(obstruction,blocked).valid).toBe(false);
      const blockedTrace=physicalTrace(obstruction,30);
      const belt=obstruction.entities.find(e=>e.x===0&&e.y===10)!;
      const restored=apply(remove(blockedTrace.state,belt.id,true));
      expect(validateCorridor(restored,blocked).valid).toBe(true);
      const recovered=physicalTrace(restored,30);
      console.info("V08-WP4-ACCESS-TRACE "+JSON.stringify({route:source===independent?"independent":"corporate",
        paid:stageEvidence(baseline.rows)[0],blocked:stageEvidence(blockedTrace.rows)[0],restored:stageEvidence(recovered.rows)[0]}));
      expect(baseline.rows.reduce((n,r)=>n+r.gearMade,0)).toBeGreaterThan(0);
      expect(blockedTrace.rows.every(r=>Number.isInteger(r.revenueCents)&&Number.isInteger(r.costCents))).toBe(true);
      expect(blockedTrace.rows).toEqual(baseline.rows);
      const blockedAccess=Array.from({length:30},()=>validateCorridor(obstruction,blocked).valid);
      expect(blockedAccess).toEqual(Array(30).fill(false));
      expect(meetsCandidateBlock(blockedTrace.rows,blockedAccess,"m18")).toBe(false);
      expect(meetsCandidateBlock(recovered.rows,Array.from({length:30},()=>validateCorridor(restored,blocked).valid),"m18")).toBe(true);
      expect(recovered.rows.reduce((n,r)=>n+r.gearMade,0)).toBeGreaterThan(0);
    }
  },120_000);
});
