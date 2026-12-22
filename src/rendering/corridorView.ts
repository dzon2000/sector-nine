import type {CorridorConfig,CorridorStatus} from "../domain/corridor";

export type CorridorMark={x:number;y:number;label:string;state:"clear"|"blocked"|"unreachable"|"missing"};

/** Readable, non-interactive board marks derived from the authoritative corridor snapshot. */
export function corridorMarks(config:CorridorConfig,status:CorridorStatus):CorridorMark[]{
  const blocked=new Set(status.blockedCells.map(({x,y})=>`${x},${y}`));
  const unreachable=new Set(status.unreachableEndpointIds);
  const missing=new Set(status.missingEndpointIds);
  return [
    ...config.cells.map(({x,y})=>({x,y,label:blocked.has(`${x},${y}`)?"Blocked corridor tile":"Protected corridor tile",state:blocked.has(`${x},${y}`)?"blocked" as const:"clear" as const})),
    ...config.endpoints.map(({id,x,y})=>({x,y,
      label:missing.has(id)?`Missing service target ${id}`:unreachable.has(id)?`Unreachable service target ${id}`:`Service target ${id}`,
      state:missing.has(id)?"missing" as const:unreachable.has(id)?"unreachable" as const:"clear" as const})),
  ];
}
