import {readFileSync,writeFileSync} from "node:fs";
import {setPause} from "../src/game/commands";
import {validateSave} from "../src/persistence/indexedDb";
import {replayPaidPostM15} from "../tests/integration/economy/paid-chapter-four";

for(const route of ["independent","corporate"] as const){
  const path=(chapter:string)=>new URL(`../src/game/checkpoints/${chapter}-${route}.json`,import.meta.url);
  const input=validateSave(JSON.parse(readFileSync(path("iv"),"utf8")));
  if(input.chapterIII?.route!==route)throw new Error(`Invalid paid Chapter IV input for ${route}`);
  const checkpoint=validateSave(setPause(replayPaidPostM15(input),true));
  writeFileSync(path("v"),JSON.stringify(checkpoint)+"\n");
}
