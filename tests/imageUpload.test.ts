import { describe, expect, it } from "vitest";
import { scaledSize } from "@/lib/imageUpload";

describe("scaledSize", () => {
  it("keeps images that already fit", () => {
    expect(scaledSize(1080, 1822)).toEqual({ width: 1080, height: 1822 });
  });
  it("fits the long edge into the max, keeping the aspect ratio", () => {
    expect(scaledSize(4000, 3000)).toEqual({ width: 2000, height: 1500 });
    expect(scaledSize(1500, 6000)).toEqual({ width: 500, height: 2000 });
  });
});
