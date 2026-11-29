import {
  CHAPTER_V_BLOCK_TICKS,CHAPTER_V_GOALS,chapterVFailures,latestChapterVBlock,summarizeChapterV,
  type ChapterVActive,type ChapterVMissionId,type ChapterVTick,
} from "../domain/chapterFive";
import type {GameState} from "../domain/model";
import type {ChapterCommandResult} from "./chapterTwo";

function freshStage(id:ChapterVMissionId):ChapterVActive{
  return {id,lastFailed:null,qualifying:[],ticks:[]};
}

export function isChapterVAvailable(state:GameState):boolean{
  const chapter=state.chapterIV;
  const completedAt=state.chapterIVEvidence?.completions[1]?.tick;
  return state.chapterV===undefined&&chapter?.activeId===null&&chapter.completed.at(-1)==="M15"&&
    completedAt!==undefined&&completedAt<=state.tick;
}

export function beginChapterV(state:GameState):ChapterCommandResult{
  if(!isChapterVAvailable(state)){
    return {ok:false,message:"Chapter V is unavailable or already started.",state};
  }
  const next=structuredClone(state);
  next.chapterV={route:state.chapterIV!.route,startedAtTick:state.tick,completed:[],active:freshStage("M16")};
  return {ok:true,message:"Chapter V started: Isolation Log.",state:next};
}

/** Engine-only progression on the newly simulated tick, after production and terminal transfer. */
export function recordChapterVTick(state:GameState,sample:ChapterVTick):void{
  const chapter=state.chapterV;
  const stage=chapter?.active;
  if(!chapter||!stage||state.paused||sample.tick!==state.tick)return;
  const previous=latestChapterVBlock(stage);
  const transition=chapter.completed.at(-1)?.blocks.at(-1)?.ticks.at(-1)?.tick??chapter.startedAtTick;
  const lastTick=stage.ticks.at(-1)?.tick??previous?.ticks.at(-1)?.tick??transition;
  if(sample.tick!==lastTick+1)return;
  stage.ticks.push(sample);
  if(stage.ticks.length!==CHAPTER_V_BLOCK_TICKS)return;

  const previousDry=previous?summarizeChapterV(previous.ticks,previous.previousDry).dry:0;
  const block={previousDry,ticks:stage.ticks};
  stage.ticks=[];
  if(chapterVFailures(stage.id,summarizeChapterV(block.ticks,previousDry)).length){
    stage.lastFailed=block;
    stage.qualifying=[];
    return;
  }
  stage.qualifying.push(block);
  if(stage.qualifying.length===CHAPTER_V_GOALS[stage.id].blocks){
    chapter.completed.push({id:stage.id,blocks:stage.qualifying});
    chapter.active=stage.id==="M16"?freshStage("M17"):null;
  }
}
