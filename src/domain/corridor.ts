import {COAL_DEPOSITS,COPPER_DEPOSITS,DEPOSITS,SILICON_DEPOSITS,TERMINAL,type GameState,type Kind} from "./model";

export interface CorridorCell {x:number;y:number}
export interface CorridorEndpoint extends CorridorCell {id:string;requiredKind:Kind}
export interface CorridorConfig {entrance:CorridorCell;cells:readonly CorridorCell[];endpoints:readonly CorridorEndpoint[]}
export interface CorridorStatus {valid:boolean;blockedCells:CorridorCell[];unreachableEndpointIds:string[];missingEndpointIds:string[];error?:string}
export type CorridorFixtureId="test-access-line-v1";
const fixtureConfigs:Readonly<Record<CorridorFixtureId,CorridorConfig>>=Object.freeze({
  "test-access-line-v1":Object.freeze({
    entrance:Object.freeze({x:0,y:1}),
    cells:Object.freeze([{x:0,y:1},{x:1,y:1},{x:2,y:1}]),
    endpoints:Object.freeze([{id:"fixture-service-assembler",x:2,y:1,requiredKind:"assembler" as const}])
  })
});
export const CORRIDOR_FIXTURES=fixtureConfigs;
export function isCorridorFixtureId(value:unknown):value is CorridorFixtureId {
  return typeof value==="string"&&Object.hasOwn(fixtureConfigs,value);
}
export function getActiveCorridorConfig(state:GameState):CorridorConfig|null {
  const id=state.serviceCorridorFixtureId as CorridorFixtureId|undefined;
  const config=isCorridorFixtureId(id)?fixtureConfigs[id]:undefined;
  return config?structuredClone(config):null;
}
export function getCorridorStatus(state:GameState):CorridorStatus {
  const config=getActiveCorridorConfig(state);
  return config?validateCorridor(state,config):{valid:true,blockedCells:[],unreachableEndpointIds:[],missingEndpointIds:[]};
}
const key=({x,y}:CorridorCell)=>`${x},${y}`;
const same=(a:CorridorCell,b:CorridorCell)=>a.x===b.x&&a.y===b.y;
const neighbours=({x,y}:CorridorCell):CorridorCell[]=>[{x:x+1,y},{x:x-1,y},{x,y:y+1},{x,y:y-1}];
const validKinds:readonly Kind[]=["iron_mine","coal_mine","furnace","assembler","advanced_furnace","conveyor","copper_mine","silicon_extractor","circuit_fabricator","coal_generator","splitter"];
const fixedCells=[...DEPOSITS,...COAL_DEPOSITS,...COPPER_DEPOSITS,...SILICON_DEPOSITS,TERMINAL];

/** Deterministic service access check. Geometry and occupancy are evaluated from the supplied snapshot. */
export function validateCorridor(state:GameState,config:CorridorConfig):CorridorStatus {
  const invalid=(error:string):CorridorStatus=>({valid:false,blockedCells:[],unreachableEndpointIds:[],missingEndpointIds:[],error});
  if(!config||typeof config!=="object"||!Array.isArray(config.cells)||!Array.isArray(config.endpoints)||!config.entrance)return invalid("Corridor configuration is invalid.");
  const all=[...config.cells,config.entrance,...config.endpoints];
  if(all.some(c=>!c||!Number.isInteger(c.x)||!Number.isInteger(c.y)||c.x<0||c.y<0||c.x>=state.width||c.y>=state.height))return invalid("Corridor geometry is outside the map.");
  const cells=new Set(config.cells.map(key));
  if(config.cells.length===0||cells.size!==config.cells.length)return invalid("Corridor cells must be non-empty and unique.");
  if(!cells.has(key(config.entrance))||!(config.entrance.x===0||config.entrance.y===0||config.entrance.x===state.width-1||config.entrance.y===state.height-1))return invalid("Corridor entrance must be a protected perimeter cell.");
  if(config.endpoints.length===0||config.endpoints.some(e=>typeof e.id!=="string"||!e.id.trim()||!cells.has(key(e))))return invalid("Each corridor must have named endpoints on protected cells.");
  if(new Set(config.endpoints.map(e=>e.id)).size!==config.endpoints.length)return invalid("Corridor endpoint names must be unique.");
  if(new Set(config.endpoints.map(key)).size!==config.endpoints.length)return invalid("Corridor endpoint cells must be unique.");
  if(config.endpoints.some(e=>!validKinds.includes(e.requiredKind)||e.requiredKind==="sell_terminal"))return invalid("Corridor endpoint target kind is invalid.");
  if([...config.cells,...config.endpoints].some(c=>fixedCells.some(f=>same(c,f))))return invalid("Corridor geometry cannot include a deposit or the sales terminal.");
  const reached=new Set<string>(), queue:CorridorCell[]=[config.entrance];reached.add(key(config.entrance));
  for(let i=0;i<queue.length;i++)for(const next of neighbours(queue[i])){const k=key(next);if(cells.has(k)&&!reached.has(k)){reached.add(k);queue.push(next);}}
  if(reached.size!==cells.size)return invalid("All protected corridor cells must be four-neighbor connected to the entrance.");
  const blockedCells=config.cells.filter(c=>state.entities.some(e=>e.x===c.x&&e.y===c.y));
  const blocked=new Set(blockedCells.map(key));
  const runtimeReached=new Set<string>(), runtimeQueue:CorridorCell[]=[];
  if(!blocked.has(key(config.entrance))){runtimeQueue.push(config.entrance);runtimeReached.add(key(config.entrance));}
  for(let i=0;i<runtimeQueue.length;i++)for(const next of neighbours(runtimeQueue[i])){const k=key(next);if(cells.has(k)&&!blocked.has(k)&&!runtimeReached.has(k)){runtimeReached.add(k);runtimeQueue.push(next);}}
  const unreachableEndpointIds=config.endpoints.filter(e=>!runtimeReached.has(key(e))).map(e=>e.id);
  const missingEndpointIds=config.endpoints.filter(e=>!neighbours(e).some(n=>state.entities.some(m=>m.kind===e.requiredKind&&m.x===n.x&&m.y===n.y))).map(e=>e.id);
  return {valid:blockedCells.length===0&&unreachableEndpointIds.length===0&&missingEndpointIds.length===0,blockedCells,unreachableEndpointIds,missingEndpointIds};
}
