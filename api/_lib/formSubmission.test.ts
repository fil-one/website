// @vitest-environment node
import { describe, expect, it } from "vitest";
import { getGreetingName } from "./formSubmission.js";

describe("getGreetingName", () => {
  it.each([
    ["Ada Lovelace", "Ada"],
    ["José", "José"],
    ["Ada K. Lovelace", "Ada"],
  ])("greets %j by first name", (name, expected) => {
    expect(getGreetingName(name)).toBe(expected);
  });

  it.each([
    ["a slash", "evil/x now"],
    ["a colon", "https:evil now"],
    ["a dot", "evil.example now"],
    ["an at sign", "any@evil now"],
    ["a line break", "Ada\nLovelace"],
    ["more than 40 characters", "a".repeat(41)],
  ])("greets nobody by name when the name has %s", (_case, name) => {
    expect(getGreetingName(name)).toBe("");
  });
});
