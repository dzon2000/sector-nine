export interface UtilizationDisplay {
  utilizationPercent:number|null;
  productiveTicks:number;
  utilizationSampleCount:number;
  ticks:number;
}

export function formatUtilization(value:UtilizationDisplay):string {
  const percent=value.utilizationPercent===null?"N/A":`${Math.round(value.utilizationPercent)}%`;
  return `${percent} (${value.productiveTicks}/${value.utilizationSampleCount} productive samples; ${value.ticks}/60 active ticks observed)`;
}
