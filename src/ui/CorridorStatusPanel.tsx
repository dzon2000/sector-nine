import {getActiveCorridorConfig,getCorridorStatus} from "../domain/corridor";
import type {GameState} from "../domain/model";

export function CorridorStatusPanel({state}:{state:GameState}){
  const config=getActiveCorridorConfig(state);
  if(!config)return null;
  const status=getCorridorStatus(state);
  return <section className="corridor-status" aria-label="Service corridor status" data-testid="corridor-status">
    <h3>Service corridor</h3>
    <p>{status.valid?"Access clear":"Access blocked"}</p>
    {status.blockedCells.length>0&&<p>Blocked cells: {status.blockedCells.map(({x,y})=>`(${x},${y})`).join(" · ")}</p>}
    {status.unreachableEndpointIds.length>0&&<p>Unreachable targets: {status.unreachableEndpointIds.join(" · ")}</p>}
    {status.missingEndpointIds.length>0&&<p>Missing service targets: {status.missingEndpointIds.join(" · ")}</p>}
  </section>;
}
