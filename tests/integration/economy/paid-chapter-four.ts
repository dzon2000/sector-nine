import {beginChapterIV} from "../../../src/game/chapterFour";
import {place,remove,setPause,setSplitterMode,type CommandResult} from "../../../src/game/commands";
import {tick} from "../../../src/simulation/engine";
import type {GameState} from "../../../src/domain/model";

function apply(result:CommandResult):GameState{
  if(!result.ok)throw new Error(result.message);
  return result.state;
}

function until(state:GameState,ready:(state:GameState)=>boolean,limit:number){
  for(let elapsed=0;elapsed<limit&&!ready(state);elapsed++)state=tick(state);
  if(!ready(state))throw new Error("Paid Chapter IV replay did not reach its next stage.");
  return state;
}

/** Same paid change and copper shipment as the accepted v0.6 factory replay. */
export function replayPaidPostM15(paidPostM13:GameState):GameState{
  const chapter=apply(beginChapterIV(setPause(paidPostM13,false)));
  const m15=until(chapter,state=>state.chapterIV?.activeId==="M15",30);
  const old=m15.entities.find(entity=>entity.x===7&&entity.y===1);
  if(old?.kind!=="conveyor")throw new Error("Paid Chapter IV output conveyor is missing.");
  const vacancy=apply(remove(m15,old.id,true));
  const shipment=apply(place(vacancy,"splitter",7,1,"N"));
  const batch=until(shipment,state=>state.chapterIV!.copperShipmentTicks.length===3,40);
  const prioritized=apply(setSplitterMode(batch,vacancy.nextId,"clockwise"));
  return until(prioritized,state=>state.chapterIV?.completed.length===2,60);
}
