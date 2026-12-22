import {describe,it,expect} from "vitest";
import {formatUtilization} from "../../src/ui/diagnosticFormat";

describe("utilization presentation",()=>{
  it("shows N/A when the window has no productive samples",()=>{
    expect(formatUtilization({utilizationPercent:null,productiveTicks:0,utilizationSampleCount:0,ticks:4}))
      .toBe("N/A (0/0 productive samples; 4/60 active ticks observed)");
  });

  it("uses productive samples as the percentage denominator and marks partial windows",()=>{
    expect(formatUtilization({utilizationPercent:50,productiveTicks:2,utilizationSampleCount:4,ticks:7}))
      .toBe("50% (2/4 productive samples; 7/60 active ticks observed)");
  });

  it("reports the observed denominator for a full window",()=>{
    expect(formatUtilization({utilizationPercent:100,productiveTicks:60,utilizationSampleCount:60,ticks:60}))
      .toBe("100% (60/60 productive samples; 60/60 active ticks observed)");
  });
});
