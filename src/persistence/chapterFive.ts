import {
  CHAPTER_V_BLOCK_TICKS,CHAPTER_V_GOALS,CHAPTER_V_MISSIONS,chapterVFailures,summarizeChapterV,
  type ChapterVBlock,type ChapterVTick,
} from "../domain/chapterFive";
import {DIAGNOSTIC_HISTORY_TICKS,type GameState} from "../domain/model";

const fields=(value:unknown,keys:readonly string[])=>value!==null&&typeof value==="object"&&
  !Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const count=(value:unknown):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=0;

export function assertChapterVSave(state:GameState):void{
  const chapter=state.chapterV;
  if(chapter===undefined)return;
  const invalid=()=>new Error("Invalid Chapter V progression or physical evidence. Save preserved.");
  const previous=state.chapterIV;
  const m15=state.chapterIVEvidence?.completions[1]?.tick;
  if(!fields(chapter,["route","startedAtTick","completed","active"])||
    previous?.activeId!==null||previous.completed.at(-1)!=="M15"||chapter.route!==previous.route||
    m15===undefined||!count(chapter.startedAtTick)||chapter.startedAtTick<m15||chapter.startedAtTick>state.tick||
    !Array.isArray(chapter.completed)||chapter.completed.length>CHAPTER_V_MISSIONS.length){
    throw invalid();
  }

  const samples=state.diagnostics!.samples;
  const byTick=new Map(samples.map(sample=>[sample.tick,sample]));
  const trackedFrom=Math.max(chapter.startedAtTick+1,state.tick-DIAGNOSTIC_HISTORY_TICKS+1);
  const totals={gearProduced:0,gearSales:0,circuitProduced:0,circuitSales:0};

  function verifySamples(ticks:ChapterVTick[],first:number){
    for(const [index,sample] of ticks.entries()){
      const tick=first+index;
      const diagnostic=byTick.get(tick);
      if(!fields(sample,["tick","gearProduced","gearSales","circuitProduced","circuitSales"])||
        sample.tick!==tick||tick>state.tick||
        !count(sample.gearSales)||!count(sample.circuitSales)||sample.gearSales+sample.circuitSales>1||
        !count(sample.gearProduced)||!count(sample.circuitProduced)||
        sample.gearProduced+sample.circuitProduced>state.width*state.height-1||
        (tick>=trackedFrom&&(!diagnostic||sample.gearSales!==diagnostic.terminalSales.gear||
          sample.circuitSales!==diagnostic.terminalSales.circuit||
          sample.gearProduced!==diagnostic.chapterVProduction?.gear||
          sample.circuitProduced!==diagnostic.chapterVProduction?.circuit))){
        throw invalid();
      }
      totals.gearProduced+=sample.gearProduced;
      totals.gearSales+=sample.gearSales;
      totals.circuitProduced+=sample.circuitProduced;
      totals.circuitSales+=sample.circuitSales;
    }
  }

  function verifyBlocks(blocks:ChapterVBlock[],activation:number){
    let end:number|undefined;
    let dry=0;
    const summaries=[];
    for(const block of blocks){
      if(!fields(block,["previousDry","ticks"])||!Array.isArray(block.ticks)||
        block.ticks.length!==CHAPTER_V_BLOCK_TICKS)throw invalid();
      const first=block.ticks[0]?.tick;
      if(!count(first)||first<=activation||(first-activation-1)%CHAPTER_V_BLOCK_TICKS!==0||
        !count(block.previousDry)||block.previousDry>first-activation-1||
        (end!==undefined&&(first!==end+1||block.previousDry!==dry)))throw invalid();
      // The recent physical log can prove the carried dry run, or a lower bound if it starts mid-run.
      let last=first-1;
      while(last>activation&&byTick.get(last)?.terminalSales.circuit===0)last--;
      if((last===activation||byTick.has(last))
        ?block.previousDry!==first-1-last
        :block.previousDry<first-1-last)throw invalid();
      verifySamples(block.ticks,first);
      const summary=summarizeChapterV(block.ticks,block.previousDry);
      end=first+CHAPTER_V_BLOCK_TICKS-1;
      dry=summary.dry;
      summaries.push(summary);
    }
    return {end:end??activation,summaries};
  }

  let boundary=chapter.startedAtTick;
  for(const [index,completion] of chapter.completed.entries()){
    const id=CHAPTER_V_MISSIONS[index];
    if(!fields(completion,["id","blocks"])||completion.id!==id||!Array.isArray(completion.blocks)||
      completion.blocks.length!==CHAPTER_V_GOALS[id].blocks)throw invalid();
    const proof=verifyBlocks(completion.blocks,boundary);
    if(proof.summaries.some(summary=>chapterVFailures(id,summary).length))throw invalid();
    boundary=proof.end;
  }

  const expected=CHAPTER_V_MISSIONS[chapter.completed.length];
  const active=chapter.active;
  if(expected){
    if(!active||!fields(active,["id","lastFailed","qualifying","ticks"])||active.id!==expected||
      !Array.isArray(active.qualifying)||active.qualifying.length>=CHAPTER_V_GOALS[expected].blocks||
      !Array.isArray(active.ticks))throw invalid();
    const blocks=active.lastFailed===null?active.qualifying:[active.lastFailed,...active.qualifying];
    const {end,summaries}=verifyBlocks(blocks,boundary);
    if(summaries.some((summary,index)=>{
      const failed=chapterVFailures(expected,summary).length>0;
      return failed!==(index===0&&active.lastFailed!==null);
    })||(active.lastFailed===null&&blocks.length>0&&blocks[0].ticks[0].tick!==boundary+1)||
      active.ticks.length>=CHAPTER_V_BLOCK_TICKS||active.ticks.length!==state.tick-end)throw invalid();
    verifySamples(active.ticks,end+1);
  }else if(active!==null){
    throw invalid();
  }

  const end=active?state.tick:boundary;
  for(let tick=trackedFrom;tick<=end;tick++)if(!byTick.has(tick))throw invalid();
  for(const sample of samples){
    const tracking=sample.tick>chapter.startedAtTick&&sample.tick<=end;
    if(tracking!==(sample.chapterVProduction!==undefined))throw invalid();
  }
  const ledger=state.materialLedger!;
  if(totals.gearProduced>ledger.gear.produced||totals.gearSales>ledger.gear.sold||
    totals.circuitProduced>ledger.circuit.produced||totals.circuitSales>ledger.circuit.sold)throw invalid();
}
