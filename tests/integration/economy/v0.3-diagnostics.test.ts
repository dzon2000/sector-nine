import {describe,expect,it} from "vitest";
import {createGame,type Entity,type GameState} from "../../../src/domain/model";
import {place,remove,setPause} from "../../../src/game/commands";
import {tick,runTicks} from "../../../src/simulation/engine";
import {entityDiagnostics,terminalDiagnostics,diagnosticHint} from "../../../src/game/diagnostics";
import {validateSave} from "../../../src/persistence/indexedDb";
import independentChapterV from "../../../src/game/checkpoints/v-independent.json";
import corporateChapterV from "../../../src/game/checkpoints/v-corporate.json";
import {formatUtilization} from "../../../src/ui/diagnosticFormat";

function add(s:GameState,kind:"conveyor"|"furnace"|"iron_mine"|"coal_mine"|"assembler"|"advanced_furnace",x:number,y:number,direction:"N"|"E"|"S"|"W"="E"):GameState{
  const r=place(s,kind,x,y,direction);
  expect(r.ok,r.message).toBe(true);
  return r.state;
}
function raw(kind:Entity["kind"],id:number,x:number,y:number,extras:Partial<Entity>={}):Entity{
  return {id,kind,x,y,direction:"E",output:null,belt:null,oreInput:0,cycle:null,status:"waiting_for_inputs",
    inputBuffers:{},reservedInputs:{},...extras};
}
function setupMachine():GameState{
  let s=createGame();s.mission.activeId="M3";
  s=add(s,"furnace",5,5);
  s=add(s,"conveyor",6,5);
  s.paused=false;
  return s;
}
describe("WP4 authoritative 60-active-tick diagnostic counters",()=>{
  it("records the exact unserved fabricator and gives power denial diagnostic precedence",()=>{
    let s=createGame();
    s.paused=false;
    s.entities.push(raw("circuit_fabricator",s.nextId++,4,4,{cycle:3}));
    s.entities.push(raw("circuit_fabricator",s.nextId++,5,4,{cycle:3}));
    s=tick(s);
    const sample=s.diagnostics!.samples.at(-1)!;
    expect(sample.entities["2"]).toMatchObject({status:"power_denied",productiveSample:false});
    expect(sample.entities["3"]).toMatchObject({status:"power_denied",productiveSample:false});
    expect(sample.powerDeniedFabricatorIds).toEqual([2,3]);
  });
  it("reports utilization with its observed and known sample counts, without inventing legacy values",()=>{
    let s=setupMachine();
    const furnace=s.entities.find(e=>e.kind==="furnace")!;
    s=runTicks(s,3);
    const full=entityDiagnostics(s,furnace.id)!;
    expect(full.utilizationPercent).toBe(0);
    expect(full.utilizationSampleCount).toBe(3);
    expect(full.utilizationWindowTicks).toBe(3);
    // Current-version shipped checkpoints can contain history from before this
    // field was added. Those samples are unknown, not idle/zero-utilization.
    for(const sample of s.diagnostics!.samples)delete sample.entities[String(furnace.id)]!.productiveSample;
    const partial=entityDiagnostics(s,furnace.id)!;
    expect(partial.utilizationPercent).toBeNull();
    expect(partial.utilizationSampleCount).toBe(0);
    expect(partial.utilizationWindowTicks).toBe(3);
  });
  it("classifies missing ore/coal/ingots as input starvation once per entity and simulation tick",()=>{
    let s=setupMachine();
    s=runTicks(s,60);
    const furnace=s.entities.find(e=>e.kind==="furnace")!;
    expect(entityDiagnostics(s,furnace.id)).toMatchObject({
      ticks:60,workingTicks:0,inputStarvedTicks:60,outputBlockedTicks:0,
      completedUnits:0,completedPer60Ticks:0
    });
    expect(diagnosticHint(s,furnace.id)).toMatch(/iron ore/i);
    s.entities.push(raw("advanced_furnace",20,7,5,{inputBuffers:{iron_ingot:2}}));
    s.entities.push(raw("assembler",21,8,6,{inputBuffers:{iron_ingot:1}}));
    s.nextId=22;
    s=tick(s);
    expect(diagnosticHint(s,20)).toMatch(/coal/i);
    expect(diagnosticHint(s,21)).toMatch(/ingot/i);
  });
  it("counts processing completion separately from working, input starvation and blocked output",()=>{
    let s=setupMachine();
    const furnace=s.entities.find(e=>e.kind==="furnace")!;
    furnace.inputBuffers={iron_ore:2};furnace.oreInput=2;
    s.materialLedger!.iron_ore.opening=2;
    // Keep the downstream belt occupied, so completed output cannot discharge.
    s.entities.find(e=>e.kind==="conveyor")!.belt="iron_ingot";
    s.materialLedger!.iron_ingot.opening=1;
    s=runTicks(s,6);
    const d=entityDiagnostics(s,furnace.id)!;
    expect(d.ticks).toBe(6);
    expect(d.completedUnits).toBe(1);
    expect(s.diagnostics!.samples.some(sample=>sample.entities[String(furnace.id)]?.completedUnits===1&&
      sample.entities[String(furnace.id)]?.productiveSample===true)).toBe(true);
    expect(d.workingTicks+d.inputStarvedTicks+d.outputBlockedTicks).toBe(6);
    expect(d.outputBlockedTicks).toBeGreaterThan(0);
    expect(d.completedPer60Ticks).toBe(10); // 1 / 6 * 60
    expect(diagnosticHint(s,furnace.id)).toMatch(/output|downstream/i);
  });
  it("occupied output is blocked, clearing downstream permits resumed work",()=>{
    let s=setupMachine();
    const furnace=s.entities.find(e=>e.kind==="furnace")!;
    furnace.output="iron_ingot";furnace.inputBuffers={iron_ore:2};furnace.oreInput=2;
    s.materialLedger!.iron_ingot.opening=1;s.materialLedger!.iron_ore.opening=2;
    const belt=s.entities.find(e=>e.kind==="conveyor")!;
    belt.belt="iron_ingot";s.materialLedger!.iron_ingot.opening++;
    s=tick(s);
    expect(entityDiagnostics(s,furnace.id)?.outputBlockedTicks).toBe(1);
    s.entities.find(e=>e.id===belt.id)!.belt=null; // clear obstacle on current cloned state
    s=tick(s);
    expect(entityDiagnostics(s,furnace.id)?.workingTicks).toBeGreaterThan(0);
  });
  it("distinguishes occupied moving conveyor from occupied-but-stalled; records actual departures",()=>{
    const s=createGame();
    s.paused=false;
    s.entities.push(raw("conveyor",s.nextId++,9,5,{belt:"gear"}));
    let n=tick(s);
    expect(entityDiagnostics(n,2)).toMatchObject({ticks:1,conveyorMoves:1,conveyorStalledTicks:0});
    expect(terminalDiagnostics(n).sales.gear).toBe(1);
    n.entities.find(e=>e.id===2)!.belt="steel";
    n.entities.find(e=>e.id===2)!.direction="W";
    n=tick(n);
    expect(entityDiagnostics(n,2)).toMatchObject({ticks:2,conveyorMoves:1,conveyorStalledTicks:1});
    expect(terminalDiagnostics(n).sales.steel).toBe(0);
  });
  it("simultaneous belt movement along occupied chain is not falsely stalled",()=>{
    let s=createGame();s.paused=false;
    s.entities.push(raw("conveyor",2,8,5,{belt:"gear"}));
    s.entities.push(raw("conveyor",3,9,5,{belt:"steel"}));
    s=tick(s);
    expect(entityDiagnostics(s,2)).toMatchObject({conveyorMoves:1,conveyorStalledTicks:0});
    expect(entityDiagnostics(s,3)).toMatchObject({conveyorMoves:1,conveyorStalledTicks:0});
    expect(terminalDiagnostics(s)).toMatchObject({ticks:1,totalSales:1,sales:{steel:1}});
    expect(s.entities.find(e=>e.id===3)?.belt).toBe("gear");
  });
  it("tracks terminal per-material sales and bounds counters to 60 active ticks without wall-clock",()=>{
    let s=createGame();s.paused=false;
    s.entities.push(raw("conveyor",s.nextId++,9,5,{belt:"gear"}));
    s=tick(s);
    expect(terminalDiagnostics(s).sales.gear).toBe(1);
    s=runTicks(s,59);
    expect(terminalDiagnostics(s).ticks).toBe(60);
    expect(terminalDiagnostics(s).totalSales).toBe(1);
    s=tick(s);
    expect(terminalDiagnostics(s).totalSales).toBe(0);
    const paused=setPause(s,true);
    expect(runTicks(paused,150)).toEqual(paused);
    expect(terminalDiagnostics(paused)).toEqual(terminalDiagnostics(s));
  });
  it("prunes old metrics on demolition/replacement and never attributes counts by location",()=>{
    let s=createGame();s.mission.activeId="M3";
    s=add(s,"conveyor",4,5);s.paused=false;s=runTicks(s,10);
    const id=s.entities.find(e=>e.x===4&&e.y===5)!.id;
    expect(entityDiagnostics(s,id)?.ticks).toBe(10);
    const demolished=remove(s,id,true);
    expect(demolished.ok).toBe(true);s=demolished.state;
    expect(entityDiagnostics(s,id)).toBeNull();
    s=add(s,"conveyor",4,5);
    const replacement=s.entities.find(e=>e.x===4&&e.y===5)!;
    expect(replacement.id).not.toBe(id);
    expect(entityDiagnostics(s,replacement.id)).toBeNull();
    s=tick(s);
    expect(entityDiagnostics(s,replacement.id)?.ticks).toBe(1);
    expect(entityDiagnostics(s,id)).toBeNull();
  });
  it("resumes machine, belt and terminal diagnostics identically after current save/restore",()=>{
    let s=createGame();s.paused=false;
    s.entities.push(raw("conveyor",s.nextId++,9,5,{belt:"gear"}));
    s=runTicks(s,28);
    const restored=validateSave(JSON.parse(JSON.stringify(s)));
    expect(restored).toEqual(s);
    expect(runTicks(restored,100)).toEqual(runTicks(s,100));
  });
  it.each([["Independent",independentChapterV],["Corporate",corporateChapterV]] as const)(
    "accepts the shipped %s paid checkpoint and preserves its observed utilization denominator",(_route,checkpoint)=>{
      const restored=validateSave(checkpoint);
      const existing=restored.entities.find(entity=>restored.diagnostics!.samples.some(sample=>sample.entities[String(entity.id)]));
      expect(existing).toBeDefined();
      const counters=entityDiagnostics(restored,existing!.id)!;
      expect(counters.utilizationSampleCount).toBeLessThanOrEqual(counters.utilizationWindowTicks);
      const display=formatUtilization(counters);
      expect(display).toContain(`${counters.utilizationSampleCount} productive samples`);
      expect(display).toContain(`${counters.utilizationWindowTicks}/60 active ticks observed`);
    }
  );
  it("rejects corrupt diagnostic samples without discarding existing save",()=>{
    let s=createGame();s.paused=false;s=runTicks(s,5);
    const corrupt=structuredClone(s);
    corrupt.diagnostics!.samples[0].tick=-1;
    expect(()=>validateSave(corrupt)).toThrow();
    const duplicate=structuredClone(s);
    duplicate.diagnostics!.samples.push({...duplicate.diagnostics!.samples.at(-1)!});
    expect(()=>validateSave(duplicate)).toThrow();
    const unknownDeniedId=structuredClone(s);
    unknownDeniedId.diagnostics!.samples[0].powerDeniedFabricatorIds=[999];
    expect(()=>validateSave(unknownDeniedId)).toThrow();
    const wrongKindDeniedId=structuredClone(s);
    wrongKindDeniedId.diagnostics!.samples[0].powerDeniedFabricatorIds=[2];
    expect(()=>validateSave(wrongKindDeniedId)).toThrow();
    const malformedProductiveFlag=structuredClone(s);
    const sampledId=Object.keys(malformedProductiveFlag.diagnostics!.samples[0].entities)[0]!;
    malformedProductiveFlag.diagnostics!.samples[0].entities[sampledId]!.productiveSample="yes" as unknown as boolean;
    expect(()=>validateSave(malformedProductiveFlag)).toThrow();
  });
});
