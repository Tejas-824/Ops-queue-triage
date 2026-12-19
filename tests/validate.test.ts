import { describe, it, expect } from "vitest";
import { validateNewRequest } from "../lib/validate";

const good = { title: "Fix login page", priority: 2, skill: "ui", effortPoints: 3 };

describe("validateNewRequest", () => {
  it("accepts a good request and trims the title", () => {
    const result = validateNewRequest({ ...good, title: "  Fix login page  " });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.title).toBe("Fix login page");
  });

  it("rejects things that are not objects", () => {
    expect(validateNewRequest(null).ok).toBe(false);
    expect(validateNewRequest("hello").ok).toBe(false);
    expect(validateNewRequest([]).ok).toBe(false);
  });

  it("rejects a title that is too short or too long", () => {
    expect(validateNewRequest({ ...good, title: "ab" }).ok).toBe(false);
    expect(validateNewRequest({ ...good, title: "a".repeat(121) }).ok).toBe(false);
    expect(validateNewRequest({ ...good, title: "a".repeat(120) }).ok).toBe(true);
  });

  it("rejects a bad priority", () => {
    expect(validateNewRequest({ ...good, priority: 0 }).ok).toBe(false);
    expect(validateNewRequest({ ...good, priority: 4 }).ok).toBe(false);
    expect(validateNewRequest({ ...good, priority: "1" }).ok).toBe(false);
  });

  it("rejects an unknown skill", () => {
    expect(validateNewRequest({ ...good, skill: "design" }).ok).toBe(false);
  });

  it("rejects bad effort points", () => {
    expect(validateNewRequest({ ...good, effortPoints: 0 }).ok).toBe(false);
    expect(validateNewRequest({ ...good, effortPoints: 6 }).ok).toBe(false);
    expect(validateNewRequest({ ...good, effortPoints: 2.5 }).ok).toBe(false);
  });

  it("reports every problem at once", () => {
    const result = validateNewRequest({});
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors).toHaveLength(4);
  });
});