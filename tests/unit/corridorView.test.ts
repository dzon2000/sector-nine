import {describe,expect,it} from "vitest";
import {corridorMarks} from "../../src/rendering/corridorView";

describe("corridor board marks",()=>{
  it("marks protected cells, blocked cells, and unreachable service targets with explicit text",()=>{
    const config={entrance:{x:0,y:1},cells:[{x:0,y:1},{x:1,y:1}],endpoints:[{id:"forge",x:2,y:1,requiredKind:"furnace" as const},{id:"press",x:3,y:1,requiredKind:"assembler" as const}]};
    const marks=corridorMarks(config,{valid:false,blockedCells:[{x:1,y:1}],unreachableEndpointIds:["forge"],missingEndpointIds:["press"]});
    expect(marks).toEqual([
      {x:0,y:1,label:"Protected corridor tile",state:"clear"},
      {x:1,y:1,label:"Blocked corridor tile",state:"blocked"},
      {x:2,y:1,label:"Unreachable service target forge",state:"unreachable"},
      {x:3,y:1,label:"Missing service target press",state:"missing"},
    ]);
  });
});
