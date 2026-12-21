import { describe, expect, it } from "vitest";
import { goalDestination, goalKey, goalMatchesResume, parseGoal } from "./studyGoal";

describe("local study goals", () => {
  it("keeps different exams, accounts and guests separate regardless of display language", () => {
    expect(new Set([goalKey("jlpt", null), goalKey("toeic", null), goalKey("jlpt", "one"), goalKey("jlpt", "two")]).size).toBe(4);
  });

  it("keeps a dismissed prompt separate from a missing or invalid goal", () => {
    expect(parseGoal("jlpt", "skip")).toBe("skip");
    for (const value of [null, "null", "{}", "oops", "[]", '{"target":"../../admin"}', '{"target":"750"}']) {
      expect(parseGoal("jlpt", value)).toBeNull();
    }
  });

  it("uses only valid, exam-specific fields and never a stored URL", () => {
    const raw = JSON.stringify({target:"n2", stage:"studying", focus:"lis", href:"https://example.com"});
    expect(parseGoal("jlpt", raw)).toEqual({target:"n2", stage:"studying", focus:"lis"});
    expect(parseGoal("toeic", raw)).toBeNull();
    expect(parseGoal("itpassport", raw)).toBeNull();
    expect(goalDestination("jlpt", parseGoal("jlpt", raw))).toBe("/jlpt/n2/practice/lis");
    expect(goalDestination("jlpt", parseGoal("jlpt", '{"stage":"starting"}'))).toBe("/jlpt");
  });

  it("uses a section chooser for TOEIC and never guesses a part from a score", () => {
    expect(goalDestination("toeic", parseGoal("toeic",'{"target":"750","focus":"rea"}'))).toBe("/toeic#toeic-REA");
    expect(goalDestination("toeic", parseGoal("toeic",'{"target":"750"}'))).toBe("/toeic");
    expect(goalDestination("toeic", "skip")).toBe("/toeic");
    expect(parseGoal("toeic",'{"target":"999"}')).toBeNull();
    expect(parseGoal("toeic",'{"focus":"gra"}')).toBeNull();
  });

  it("does not send learners to an empty practice set for a level without questions", () => {
    const goal = parseGoal("jlpt", '{"target":"n2","focus":"lis"}');
    expect(goalDestination("jlpt", goal, { n2: 0 })).toBe("/jlpt/n2");
    expect(goalDestination("jlpt", goal, { n2: 1 })).toBe("/jlpt/n2/practice/lis");
  });

  it("prioritizes a changed goal over an unrelated position without erasing it", () => {
    const jlpt = parseGoal("jlpt", '{"target":"n2","focus":"lis"}');
    const toeic = parseGoal("toeic", '{"target":"750","focus":"rea"}');
    expect(goalMatchesResume("jlpt", jlpt, "/jlpt/n5/practice/lis")).toBe(false);
    expect(goalMatchesResume("jlpt", jlpt, "/jlpt/n2/practice/gra")).toBe(false);
    expect(goalMatchesResume("jlpt", jlpt, "/jlpt/n2/practice/lis")).toBe(true);
    expect(goalMatchesResume("toeic", toeic, "/toeic/practice/part-4")).toBe(false);
    expect(goalMatchesResume("toeic", toeic, "/toeic/practice/part-5")).toBe(true);
    expect(goalMatchesResume("toeic", "skip", "/toeic/practice/part-1")).toBe(true);
  });

  it("parses examDate and asked flags while rejecting invalid dates and keeping legacy goals readable", () => {
    expect(parseGoal("jlpt", '{"target":"n2"}')).toEqual({ target: "n2", stage: null, focus: null });
    expect(parseGoal("toeic", '{"target":"700","stage":"below600","focus":"rea"}')).toEqual({
      target: "700",
      stage: "below600",
      focus: "rea",
    });
    expect(parseGoal("jlpt", '{"target":"n2","examDate":"2027-07-04","asked":true}')).toEqual({
      target: "n2",
      stage: null,
      focus: null,
      examDate: "2027-07-04",
      asked: true,
    });
    expect(parseGoal("toeic", '{"target":"","stage":"","focus":"","examDate":"2027-05-23"}')).toEqual({
      target: null,
      stage: null,
      focus: null,
      examDate: "2027-05-23",
    });
    expect(parseGoal("jlpt", '{"target":"n3","examDate":""}')).toEqual({
      target: "n3",
      stage: null,
      focus: null,
    });
    expect(parseGoal("toeic", '{"asked":true}')).toEqual({
      target: null,
      stage: null,
      focus: null,
      asked: true,
    });
    expect(parseGoal("toeic", '{"target":"700","asked":false}')).toEqual({
      target: "700",
      stage: null,
      focus: null,
    });
    expect(parseGoal("toeic", '{"asked":false}')).toBeNull();
    expect(parseGoal("toeic", '{"asked":"yes"}')).toBeNull();

    for (const badDate of ["2027-13-01", "2027-00-10", "2027-07-32", "2027-02-30", "2027-04-31", "2027/07/04", "2027-7-4", "soon", 20270704]) {
      expect(parseGoal("jlpt", JSON.stringify({ target: "n2", examDate: badDate }))).toBeNull();
    }
  });
});
