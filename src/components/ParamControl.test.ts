import { formatNumber, logPosition, logValue } from "./ParamControl";

describe("log-scale slider mapping", () => {
  it("reaches both ends exactly", () => {
    expect(logValue(0, 20, 2000)).toBe(20);
    expect(logValue(1000, 20, 2000)).toBe(2000);
  });

  it("puts the geometric middle at the middle position", () => {
    expect(logValue(500, 20, 2000)).toBe(200);
    expect(logPosition(200, 20, 2000)).toBe(500);
  });

  it("clamps out-of-range values to the ends", () => {
    expect(logPosition(5, 20, 2000)).toBe(0);
    expect(logPosition(1e6, 20, 2000)).toBe(1000);
  });
});

describe("formatNumber", () => {
  it("drops trailing zeros and scales decimals with magnitude", () => {
    expect(formatNumber(20)).toBe("20");
    expect(formatNumber(1234.6)).toBe("1235");
    expect(formatNumber(12.34)).toBe("12.3");
    expect(formatNumber(0.505)).toBe("0.51");
    expect(formatNumber(-10)).toBe("-10");
  });
});
