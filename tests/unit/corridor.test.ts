import {describe,it,expect} from "vitest";
import {validateCorridor,getCorridorStatus,getActiveCorridorConfig} from "../../src/domain/corridor";
import {createGame} from "../../src/domain/model";
import {tick} from "../../src/simulation/engine";
import {place,remove,placementError} from "../../src/game/commands";
import {validateSave} from "../../src/persistence/indexedDb";

describe("corridor validation",()=>{
  it("requires every protected tile clear and connects every endpoint through orthogonal cells",()=>{
    const config={entrance:{x:0,y:1},cells:[{x:0,y:1},{x:1,y:1},{x:2,y:1},{x:1,y:2}],endpoints:[{id:"press",x:2,y:1,requiredKind:"assembler" as const}]};
    const state=createGame();
    state.entities.push({id:2,kind:"assembler",x:3,y:1,direction:"W",output:null,belt:null,oreInput:0,cycle:null,status:"waiting_for_inputs"});
    expect(validateCorridor(state,config).valid).toBe(true);
    state.entities.push({id:3,kind:"conveyor",x:1,y:2,direction:"E",output:null,belt:null,oreInput:0,cycle:null,status:"waiting_for_inputs"});
    expect(validateCorridor(state,config)).toMatchObject({valid:false,blockedCells:[{x:1,y:2}]});
  });
  it("rejects disconnected and diagonal-only access, invalid cells, and missing adjacent target",()=>{
    const config={entrance:{x:0,y:0},cells:[{x:0,y:0},{x:1,y:1}],endpoints:[{id:"press",x:2,y:1,requiredKind:"assembler" as const}]};
    expect(validateCorridor(createGame(),config).valid).toBe(false);
    const malformed={...config,cells:[{x:0,y:0},{x:0,y:0},{x:12,y:0}]};
    expect(validateCorridor(createGame(),malformed).valid).toBe(false);
  });
  it("rejects protected placement through the shared command guard without changing state",()=>{
    const state=createGame();
    state.serviceCorridorFixtureId="test-access-line-v1";
    const before=structuredClone(state);
    expect(placementError(state,"conveyor",1,1)).toContain("protected");
    const result=place(state,"conveyor",1,1,"E");
    expect(result.ok).toBe(false);expect(result.state).toBe(state);expect(state).toEqual(before);
  });
  it("keeps existing blockers operational and removable with existing refund rules",()=>{
    const state=createGame();
    state.technologies!.mechanical_components=true;
    const paidMine=place(state,"iron_mine",2,2,"N");
    expect(paidMine.ok).toBe(true);
    paidMine.state.technologies!.mechanical_components=true;
    const paidBlocker=place(paidMine.state,"conveyor",2,1,"N");
    expect(paidBlocker.ok).toBe(true);
    const placed=paidBlocker.state;
    const paidTarget=place(placed,"assembler",3,1,"S");
    expect(paidTarget.ok).toBe(true);
    paidTarget.state.serviceCorridorFixtureId="test-access-line-v1";
    paidTarget.state.paused=false;
    const running=Array.from({length:8},(_,i)=>i).reduce(s=>tick(s),paidTarget.state);
    expect(running.totalOreProduced).toBeGreaterThan(0);
    expect(running.entities.find(e=>e.x===2&&e.y===1)?.belt).toBe("iron_ore");
    expect(getCorridorStatus(running).blockedCells).toEqual([{x:2,y:1}]);
    const blockedRestore=validateSave(JSON.parse(JSON.stringify(running)));
    expect(getCorridorStatus(blockedRestore)).toEqual(getCorridorStatus(running));
    expect(tick(blockedRestore)).toEqual(tick(running));
    const balance=running.balanceCents;
    const blockerId=running.entities.find(e=>e.x===2&&e.y===1)!.id;
    const recovered=remove(running,blockerId,true);
    expect(recovered.ok).toBe(true);expect(recovered.state.balanceCents).toBe(balance+375);
    expect(recovered.state.materialLedger?.iron_ore.demolished).toBe(1);
    expect(getCorridorStatus(recovered.state).valid).toBe(true);
    const reroute=place(recovered.state,"conveyor",4,4,"E");
    expect(reroute.ok).toBe(true);
    expect(reroute.state.balanceCents).toBe(recovered.state.balanceCents-500);
    expect(reroute.state.materialLedger).toEqual(recovered.state.materialLedger);
    const continued=tick(validateSave(JSON.parse(JSON.stringify(reroute.state))));
    expect(continued).toEqual(tick(reroute.state));
  });
  it("round trips valid corridor fixtures and rejects malformed geometry without mutating input",()=>{
    const state=createGame();state.serviceCorridorFixtureId="test-access-line-v1";
    expect(validateSave(JSON.parse(JSON.stringify(state))).serviceCorridorFixtureId).toBe(state.serviceCorridorFixtureId);
    const malformed=structuredClone(state);malformed.serviceCorridorFixtureId="unknown" as "test-access-line-v1";
    expect(()=>validateSave(malformed)).toThrow(/corridor/i);
    expect(malformed.serviceCorridorFixtureId).toBe("unknown");
  });
});

describe("corridor geometry contract",()=>{
  it("provides a concrete fixture endpoint and does not expose mutable fixture configuration",()=>{
    const state=createGame();state.serviceCorridorFixtureId="test-access-line-v1";
    const config=getActiveCorridorConfig(state);
    expect(config?.endpoints).toEqual([{id:"fixture-service-assembler",x:2,y:1,requiredKind:"assembler"}]);
    expect(getCorridorStatus(state).missingEndpointIds).toEqual(["fixture-service-assembler"]);
    if(config)(config.cells as {x:number;y:number}[]).push({x:3,y:3});
    expect(getActiveCorridorConfig(state)?.cells).toHaveLength(3);
  });
  it("rejects inherited fixture names in getter and save validation",()=>{
    const state=createGame();
    for(const id of ["toString","__proto__"]){
      state.serviceCorridorFixtureId=id as "test-access-line-v1";
      expect(getActiveCorridorConfig(state)).toBeNull();
      expect(()=>validateSave(state)).toThrow(/corridor/i);
    }
  });
  it("rejects disconnected protected branches, endpoints outside protection, and forbidden fixed cells",()=>{
    const base={entrance:{x:0,y:0},cells:[{x:0,y:0},{x:1,y:0},{x:4,y:4}],endpoints:[{id:"press",x:4,y:4,requiredKind:"assembler" as const}]};
    const state=createGame();
    expect(validateCorridor(state,base).error).toMatch(/connected/i);
    expect(validateCorridor(state,{...base,cells:[{x:0,y:0},{x:1,y:0},{x:2,y:0}]}).error).toMatch(/endpoint.*protected/i);
    expect(validateCorridor(state,{...base,cells:[{x:0,y:0},{x:1,y:0},{x:2,y:0},{x:2,y:1},{x:2,y:2}],endpoints:[{id:"press",x:2,y:2,requiredKind:"assembler"}]}).error).toMatch(/terminal|deposit/i);
  });
  it("reports missing required target separately from unreachable endpoint and validates target kind",()=>{
    const state=createGame();
    const config={entrance:{x:0,y:1},cells:[{x:0,y:1},{x:1,y:1},{x:2,y:1}],endpoints:[{id:"press",x:2,y:1,requiredKind:"assembler" as const}]};
    expect(validateCorridor(state,config)).toMatchObject({missingEndpointIds:["press"],unreachableEndpointIds:[]});
    state.entities.push({id:2,kind:"assembler",x:3,y:1,direction:"W",output:null,belt:null,oreInput:0,cycle:null,status:"waiting_for_inputs"});
    expect(validateCorridor(state,config).valid).toBe(true);
    state.entities[1].kind="furnace";
    expect(validateCorridor(state,config).missingEndpointIds).toEqual(["press"]);
  });
});
