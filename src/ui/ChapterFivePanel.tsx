import {useEffect,useRef} from "react";
import {
  CHAPTER_V_BLOCK_TICKS,CHAPTER_V_GOALS,chapterVFailures,currentChapterVSummary,summarizeChapterV,type ChapterVState,
} from "../domain/chapterFive";
import {CHAPTER_TRANSMISSIONS,type ChapterVTransmissionId} from "../game/chapterNarrative";
import {MissionHeading} from "./OperationsHud";

export const CHAPTER_V_TITLES={M16:"Open the Bypass",M17:"Hold the Channel"};

const bottleneckMessages={
  gearProduction:"Increase gear production. Check assembler inputs and competing ingot demand.",
  gearSales:"Route more gears to the terminal. Check the output lane and merges.",
  circuitProduction:"Increase circuit production. Check fabricator inputs and power.",
  circuitSales:"Route more circuits to the terminal. Check the output lane and merges.",
  gap:"Circuit deliveries are too far apart. Check supply and routing.",
};

export function ChapterFivePanel({chapter,onRead}:{
  chapter:ChapterVState|undefined;onRead:(id:ChapterVTransmissionId)=>void;
}){
  const heading=useRef<HTMLHeadingElement>(null);
  const started=!!chapter;
  const wasStarted=useRef(started);
  useEffect(()=>{
    if(started&&!wasStarted.current)heading.current?.focus();
    wasStarted.current=started;
  },[started]);

  if(!chapter)return null;
  const stage=chapter.active;
  const read=(id:ChapterVTransmissionId)=><button onClick={()=>onRead(id)}>Read {CHAPTER_TRANSMISSIONS[id].label}</button>;
  if(!stage)return <section className="mission-layout" aria-label="Chapter V objectives">
    <MissionHeading title="The Isolation Log Complete" headingRef={heading}/>
    <div className="mission-summary">
      <p>Return to free play. The recovered isolation log is in the archive.</p>
      {read("isolation-log-recovered")}
    </div>
  </section>;

  const goal=CHAPTER_V_GOALS[stage.id];
  const summary=currentChapterVSummary(stage);
  const last=stage.lastFailed;
  const failures=last&&!stage.qualifying.length?chapterVFailures(stage.id,summarizeChapterV(last.ticks,last.previousDry)):[];
  return <section className="mission-layout chapter-five-objectives" aria-label="Chapter V objectives">
    <MissionHeading id={stage.id} title={CHAPTER_V_TITLES[stage.id]} headingRef={heading}/>
    <div className="mission-summary">
      <p>Block · {stage.ticks.length} of {CHAPTER_V_BLOCK_TICKS} simulation ticks
        {stage.id==="M17"&&<> · Qualifying blocks · {stage.qualifying.length} / {goal.blocks} consecutive</>}</p>
      <ul className="mission-values">
        <li>Gears produced · {summary.gearProduced} / {goal.gear}</li>
        <li>Gears sold · {summary.gearSales} / {goal.gear}</li>
        <li>Circuits produced · {summary.circuitProduced} / {goal.circuit}</li>
        <li>Circuits sold · {summary.circuitSales} / {goal.circuit}</li>
        <li className={summary.gap>goal.gap?"fault":undefined}>
          Circuit sale gap · {summary.gap} ticks / max {goal.gap}
        </li>
      </ul>
      <p data-testid="mission-bottleneck">{summary.gap>goal.gap?bottleneckMessages.gap:
        failures.length?`Last block: ${bottleneckMessages[failures.includes("gap")?"gap":failures[0]]}`:
        "Collect the full block. Production and terminal sales count separately."}</p>
    </div>
    <div className="chapter-five-dispatch">
      {read(stage.id==="M16"?`isolation-log-${chapter.route}`:"isolation-log-operator")}
    </div>
  </section>;
}
