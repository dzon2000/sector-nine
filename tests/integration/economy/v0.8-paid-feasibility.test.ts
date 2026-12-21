import {describe,expect,it} from "vitest";
import {validateSave} from "../../../src/persistence/indexedDb";
import {validateCorridor,type CorridorConfig} from "../../../src/domain/corridor";
import independent from "../../../src/game/checkpoints/iv-independent.json";
import corporate from "../../../src/game/checkpoints/iv-corporate.json";
import {replayPaidPostM15} from "./paid-chapter-four";

const corridor:CorridorConfig={entrance:{x:0,y:11},cells:[{x:0,y:11},{x:0,y:10},{x:0,y:9},{x:0,y:8}],
  endpoints:[{id:"gear-service",x:0,y:8,requiredKind:"assembler"}]};
const replay=(checkpoint:unknown)=>replayPaidPostM15(validateSave(checkpoint));

describe("v0.8 WP4 paid access candidate probe",()=>{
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
    }
  });
});
