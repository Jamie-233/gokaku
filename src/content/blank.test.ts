import { describe, expect, it } from "vitest";
import { splitAtBlank } from "./blank";

describe("splitAtBlank", () => {
  it("finds the blank of JLPT and TOEIC stems", () => {
    expect(splitAtBlank("気温が上がる（\u3000\u3000）、エアコンの売れ行きも伸びている。")).toEqual({
      before: "気温が上がる",
      after: "、エアコンの売れ行きも伸びている。",
    });
    expect(splitAtBlank("Ms. Nakamura delivered an exceptionally _______ proposal.")).toEqual({
      before: "Ms. Nakamura delivered an exceptionally ",
      after: " proposal.",
    });
  });

  it("leaves brackets with text and stems without a blank alone", () => {
    expect(splitAtBlank("（カメラ屋で）客「お願いします。」")).toBeNull();
    expect(splitAtBlank("Which word fits?")).toBeNull();
  });
});
