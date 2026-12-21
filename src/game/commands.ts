import {createGame,DEFINITIONS,DEPOSITS,COAL_DEPOSITS,COPPER_DEPOSITS,SILICON_DEPOSITS,ITEMS,SPLITTER_MODES,STEP,rotate,type SplitterMode,type Direction,type Entity,type GameState,type Kind} from "../domain/model";
import {getActiveCorridorConfig} from "../domain/corridor";
export type CommandResult={ok:boolean;message:string;state:GameState};
export type GridPoint={x:number;y:number};
export type ConveyorPlacement=GridPoint&{direction:Direction};
export type ConveyorRunPreview={placements:ConveyorPlacement[];costCents:number;error?:string};
export type DemolitionItemEvidence={id:number;kind:Kind;refundCents:number;destroyed:Partial<Record<(typeof ITEMS)[number],number>>};
export type DemolitionPreview={start:GridPoint;end:GridPoint;ids:number[];excludedTerminalIds:number[];refundCents:number;items:DemolitionItemEvidence[]};
function copy(s:GameState):GameState{return structuredClone(s);}
/** Shared by the command and the board preview; evaluating a tile does not change the game. */
export function placementError(s:GameState,kind:Exclude<Kind,"sell_terminal">,x:number,y:number):string|undefined {
  if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=s.width||y>=s.height)
    return "Tile outside the map.";
  if(s.entities.some(e=>e.x===x&&e.y===y))return "Tile is occupied.";
  if(getActiveCorridorConfig(s)?.cells.some(cell=>cell.x===x&&cell.y===y))return "Tile is protected by the active service corridor.";
  if(kind==="furnace"&&["M1","M2"].includes(s.mission.activeId))return "Complete M2 to unlock the furnace.";
  const technology=({coal_mine:"coal_extraction",assembler:"mechanical_components",advanced_furnace:"advanced_smelting"} as const)[kind as "coal_mine"|"assembler"|"advanced_furnace"];
  if(technology&&!s.technologies?.[technology])return "Technology not unlocked.";
  const chapterTech=({
    copper_mine:"resource_surveying",silicon_extractor:"resource_surveying",
    circuit_fabricator:"circuit_fabrication",splitter:"circuit_fabrication",
    coal_generator:"industrial_power"
  } as const)[kind as "copper_mine"|"silicon_extractor"|"circuit_fabricator"|"splitter"|"coal_generator"];
  if(chapterTech && !s.technologies?.[chapterTech])
    return "Chapter II technology not unlocked.";
  if(kind==="copper_mine"&&!COPPER_DEPOSITS.some(d=>d.x===x&&d.y===y))return "Copper mines require a copper deposit.";
  if(kind==="silicon_extractor"&&!SILICON_DEPOSITS.some(d=>d.x===x&&d.y===y))return "Silicon extractors require a silicon deposit.";
  if(kind==="coal_mine"&&!COAL_DEPOSITS.some(d=>d.x===x&&d.y===y))return "Coal mines require a coal deposit.";
  if(kind==="iron_mine"&&!DEPOSITS.some(d=>d.x===x&&d.y===y))
    return "Mines must be placed on an iron deposit.";
  if(kind!=="coal_mine"&&COAL_DEPOSITS.some(d=>d.x===x&&d.y===y))return "Deposit reserved for coal mining.";
  if(kind!=="iron_mine"&&DEPOSITS.some(d=>d.x===x&&d.y===y))
    return "Deposit reserved for an iron mine.";
  const price=DEFINITIONS[kind].price;
  if(s.balanceCents<price)return "Insufficient credits for construction.";
}

export function place(s:GameState,kind:Exclude<Kind,"sell_terminal">,x:number,y:number,direction:Direction):CommandResult {
  const error=placementError(s,kind,x,y);
  if(error)return {ok:false,message:error,state:s};
  const price=DEFINITIONS[kind].price;
  const n=copy(s);
  n.balanceCents-=price;
  if((kind==="coal_generator"||kind==="circuit_fabricator")&&!n.power)
    n.power={tick:n.tick,supply:0,demand:0,served:0,demandCovered:false,
      unpoweredProcessingTicks:0,coalBurned:0,lastServedFabricatorId:0,history:[]};
  n.entities.push({id:n.nextId++,kind,x,y,direction,output:null,belt:null,oreInput:0,inputBuffers:{},reservedInputs:{},cycle:null,status:"waiting_for_inputs",...(kind==="coal_generator"?{fuelTicksRemaining:0}:{}),...(kind==="splitter"?{splitterNext:0 as const}:{})});
  return {ok:true,message:`${DEFINITIONS[kind].label} constructed for ${(price/100).toFixed(2)} Cr.`,state:n};
}

/** Extend a grid path from its last cell toward a sampled target. Horizontal wins axis ties. */
export function traceConveyorPath(path:readonly GridPoint[],next:GridPoint):GridPoint[] {
  if(path.length===0)return [next];
  const result=path.map(point=>({...point}));
  const start=result[result.length-1];
  if(!Number.isInteger(start.x)||!Number.isInteger(start.y)||!Number.isInteger(next.x)||!Number.isInteger(next.y)||Math.abs(next.x-start.x)>11||Math.abs(next.y-start.y)>11)
    return [...result,{...next}];
  let x=start.x,y=start.y;
  const dx=next.x-x,dy=next.y-y;
  const sx=Math.sign(dx),sy=Math.sign(dy);
  const horizontalFirst=Math.abs(dx)>=Math.abs(dy);
  const stepX=()=>{while(x!==next.x){x+=sx;result.push({x,y});}};
  const stepY=()=>{while(y!==next.y){y+=sy;result.push({x,y});}};
  if(horizontalFirst){stepX();stepY();}else{stepY();stepX();}
  return result;
}
function orthogonal(a:GridPoint,b:GridPoint):boolean{return Math.abs(a.x-b.x)+Math.abs(a.y-b.y)===1;}
function deriveRun(path:readonly GridPoint[],selectedFacing:Direction):{placements:ConveyorPlacement[];error?:string} {
  if(!["N","E","S","W"].includes(selectedFacing))return {placements:[],error:"Invalid selected facing."};
  if(path.length===0)return {placements:[],error:"Conveyor run is empty."};
  const seen=new Set<string>();
  for(let i=0;i<path.length;i++){
    const point=path[i];
    if(!Number.isInteger(point.x)||!Number.isInteger(point.y))return {placements:[],error:"Conveyor path must use whole grid cells."};
    const key=`${point.x},${point.y}`;
    if(seen.has(key))return {placements:[],error:"Conveyor path cannot repeat a cell."};
    seen.add(key);
    if(i>0&&!orthogonal(path[i-1],point))return {placements:[],error:"Conveyor path must be contiguous and orthogonal."};
  }
  return {placements:path.map((point,index)=>{
    const successor=path[index+1];
    if(!successor)return {...point,direction:index===0?selectedFacing:directionBetween(path[index-1],point)};
    return {...point,direction:directionBetween(point,successor)};
  })};
}
function directionBetween(a:GridPoint,b:GridPoint):Direction {
  if(b.x>a.x)return "E";if(b.x<a.x)return "W";if(b.y>a.y)return "S";return "N";
}
function evaluateConveyorRun(s:GameState,path:readonly GridPoint[],selectedFacing:Direction):{preview:ConveyorRunPreview;state:GameState} {
  const derived=deriveRun(path,selectedFacing);
  if(derived.error)return {preview:{placements:[],costCents:0,error:derived.error},state:s};
  let candidate=s;
  for(const item of derived.placements){
    const error=placementError(candidate,"conveyor",item.x,item.y);
    if(error)return {preview:{placements:derived.placements,costCents:derived.placements.length*DEFINITIONS.conveyor.price,error},state:s};
    // Validation is sequential so repeated collisions and affordability use ordinary command rules.
    const placed=place(candidate,"conveyor",item.x,item.y,item.direction);
    if(!placed.ok)return {preview:{placements:derived.placements,costCents:derived.placements.length*DEFINITIONS.conveyor.price,error:placed.message},state:s};
    candidate=placed.state;
  }
  return {preview:{placements:derived.placements,costCents:derived.placements.length*DEFINITIONS.conveyor.price},state:candidate};
}
export function previewConveyorRun(s:GameState,path:readonly GridPoint[],selectedFacing:Direction):ConveyorRunPreview{return evaluateConveyorRun(s,path,selectedFacing).preview;}
export function placeConveyorRun(s:GameState,path:readonly GridPoint[],selectedFacing:Direction):CommandResult {
  const {preview,state}=evaluateConveyorRun(s,path,selectedFacing);
  if(preview.error)return {ok:false,message:preview.error,state:s};
  return {ok:true,message:`Constructed ${preview.placements.length} conveyors for ${(preview.costCents/100).toFixed(2)} Cr.`,state};
}
function rectangle(s:GameState,start:GridPoint,end:GridPoint):DemolitionPreview {
  if(!Number.isInteger(start.x)||!Number.isInteger(start.y)||!Number.isInteger(end.x)||!Number.isInteger(end.y)||start.x<0||start.y<0||end.x<0||end.y<0||start.x>=s.width||end.x>=s.width||start.y>=s.height||end.y>=s.height)
    return {start:{...start},end:{...end},ids:[],excludedTerminalIds:[],refundCents:0,items:[]};
  const left=Math.min(start.x,end.x),right=Math.max(start.x,end.x),top=Math.min(start.y,end.y),bottom=Math.max(start.y,end.y);
  const entities=s.entities.filter(e=>e.kind!=="sell_terminal"&&e.x>=left&&e.x<=right&&e.y>=top&&e.y<=bottom).sort((a,b)=>a.id-b.id);
  const excludedTerminalIds=s.entities.filter(e=>e.kind==="sell_terminal"&&e.x>=left&&e.x<=right&&e.y>=top&&e.y<=bottom).map(e=>e.id).sort((a,b)=>a-b);
  const items=entities.map(e=>({id:e.id,kind:e.kind,refundCents:Math.floor(DEFINITIONS[e.kind].price*0.75),destroyed:Object.fromEntries(ITEMS.map(item=>[item,(e.output===item?1:0)+(e.belt===item?1:0)+(e.inputBuffers?.[item]??0)+(e.reservedInputs?.[item]??0)]).filter(([,quantity])=>typeof quantity==="number"&&quantity>0)) as Partial<Record<(typeof ITEMS)[number],number>>}));
  return {start:{...start},end:{...end},ids:entities.map(e=>e.id),excludedTerminalIds,refundCents:items.reduce((sum,item)=>sum+item.refundCents,0),items};
}
export function previewDemolition(s:GameState,start:GridPoint,end:GridPoint):DemolitionPreview{return rectangle(s,start,end);}
export function demolishBatch(s:GameState,start:GridPoint,end:GridPoint,confirmed:DemolitionPreview):CommandResult {
  const fresh=rectangle(s,start,end);
  if(JSON.stringify(fresh)!==JSON.stringify(confirmed))return {ok:false,message:"Demolition selection changed. Review the refreshed preview and confirm again.",state:s};
  if(fresh.ids.length===0)return {ok:false,message:"No demolishable structures are selected.",state:s};
  let candidate=s;
  for(const id of fresh.ids){const result=remove(candidate,id,true);if(!result.ok)return {ok:false,message:result.message,state:s};candidate=result.state;}
  return {ok:true,message:`Demolished ${fresh.ids.length} structures. Refunded ${(fresh.refundCents/100).toFixed(2)} Cr; buffered items destroyed.`,state:candidate};
}
export function setSplitterMode(s:GameState,id:number,mode:SplitterMode):CommandResult {
  if(!s.chapterIV)
    return {ok:false,message:"Priority routing becomes available in Chapter IV.",state:s};
  const index=s.entities.findIndex(entity=>entity.id===id&&entity.kind==="splitter");
  if(index<0||!SPLITTER_MODES.includes(mode))
    return {ok:false,message:"Invalid splitter selection or mode.",state:s};
  if((s.entities[index].splitterMode??"alternating")===mode)
    return {ok:true,message:"Splitter mode unchanged.",state:s};
  const next=copy(s);
  if(mode==="alternating")delete next.entities[index].splitterMode;
  else next.entities[index].splitterMode=mode;
  return {ok:true,message:"Splitter mode set.",state:next};
}
export function turn(s:GameState,id:number):CommandResult {
  const n=copy(s), e=n.entities.find(e=>e.id===id);
  if(!e||e.kind==="sell_terminal")return {ok:false,message:"Cannot rotate this object.",state:s};
  e.direction=rotate(e.direction);return {ok:true,message:"Object rotated.",state:n};
}
/** Direct orientation is a single command regardless of previous facing. */
export function face(s:GameState,id:number,direction:Direction):CommandResult {
  const entity=s.entities.find(e=>e.id===id);
  if(!entity||entity.kind==="sell_terminal")
    return {ok:false,message:"Cannot rotate this object.",state:s};
  if(!["N","E","S","W"].includes(direction))
    return {ok:false,message:"Invalid facing.",state:s};
  if(entity.direction===direction)
    return {ok:false,message:"Facing unchanged.",state:s};
  const next=copy(s);
  next.entities.find(e=>e.id===id)!.direction=direction;
  return {ok:true,message:"Object oriented "+direction+".",state:next};
}
export function remove(s:GameState,id:number,confirmed=false):CommandResult {
  const e=s.entities.find(e=>e.id===id);
  if(!e||e.kind==="sell_terminal")return {ok:false,message:"Sales terminal cannot be removed.",state:s};
  if(!confirmed)return {ok:false,message:"Confirm demolition. Buffered items will be destroyed.",state:s};
  const n=copy(s);
  if(n.materialLedger){
    const demolish=(item:keyof typeof n.materialLedger,quantity:number)=>{n.materialLedger![item].demolished+=quantity;};
    if(e.output)demolish(e.output,1);
    if(e.belt)demolish(e.belt,1);
    for(const item of ITEMS)demolish(item,e.inputBuffers?.[item]??0);
    for(const item of ITEMS)demolish(item,e.reservedInputs?.[item]??0);
  }
  n.entities=n.entities.filter(e=>e.id!==id);
  // Entity IDs are stable. Never retain demolished machine/conveyor samples.
  for(const sample of n.diagnostics?.samples??[]){
    delete sample.entities[String(id)];
    if(sample.powerDeniedFabricatorIds)
      sample.powerDeniedFabricatorIds=sample.powerDeniedFabricatorIds.filter(deniedId=>deniedId!==id);
  }
  const refund=Math.floor(DEFINITIONS[e.kind].price*0.75);
  n.balanceCents+=refund;
  return {ok:true,message:`Demolished. Refunded ${(refund/100).toFixed(2)} Cr; buffered items destroyed.`,state:n};
}
export function setPause(s:GameState,paused:boolean):GameState {
  const n=copy(s);n.paused=paused;return n;
}
export function begin(s:GameState):GameState {
  const n=copy(s);n.introSeen=true;n.introOpen=false;n.paused=false;return n;
}
export function reset():GameState{return createGame();}
export function neighbor(e:Entity):[number,number]{const [dx,dy]=STEP[e.direction];return [e.x+dx,e.y+dy];}
