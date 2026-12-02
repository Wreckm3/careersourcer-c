import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getNextNairobiMidnight, getSeasonForDate } from "../src/lib/seasonal/calendar";

const nairobiDate = (date: string) => new Date(`${date}T12:00:00+03:00`);

describe("seasonal calendar", () => {
  it("activates Christmas from December 1 through December 25", () => {
    assert.equal(getSeasonForDate(nairobiDate("2026-11-30")), null);
    assert.deepEqual(getSeasonForDate(nairobiDate("2026-12-01")), { id: "christmas", title: "Christmas" });
    assert.deepEqual(getSeasonForDate(nairobiDate("2026-12-25")), { id: "christmas", title: "Christmas" });
    assert.deepEqual(getSeasonForDate(nairobiDate("2026-12-26")), { id: "new-year", title: "New Year" });
  });

  it("activates New Year from December 26 through January 2", () => {
    assert.deepEqual(getSeasonForDate(nairobiDate("2026-12-26")), { id: "new-year", title: "New Year" });
    assert.deepEqual(getSeasonForDate(nairobiDate("2027-01-02")), { id: "new-year", title: "New Year" });
    assert.equal(getSeasonForDate(nairobiDate("2027-01-03")), null);
  });

  it("activates Easter from Good Friday through Easter Monday", () => {
    assert.equal(getSeasonForDate(nairobiDate("2026-04-02")), null);
    assert.deepEqual(getSeasonForDate(nairobiDate("2026-04-03")), { id: "easter", title: "Easter" });
    assert.deepEqual(getSeasonForDate(nairobiDate("2026-04-06")), { id: "easter", title: "Easter" });
    assert.equal(getSeasonForDate(nairobiDate("2026-04-07")), null);
  });

  it("activates Kenyan national-holiday themes on the specified dates", () => {
    const holidays = [
      ["2026-05-01", "Labour Day"],
      ["2026-06-01", "Madaraka Day"],
      ["2026-10-20", "Mashujaa Day"],
      ["2026-12-12", "Jamhuri Day"],
    ] as const;

    for (const [date, title] of holidays) {
      assert.deepEqual(getSeasonForDate(nairobiDate(date)), { id: "kenya", title });
    }
  });

  it("activates April Fools only on April 1", () => {
    assert.deepEqual(getSeasonForDate(nairobiDate("2026-04-01")), { id: "april-fools", title: "April Fools' Day" });
    assert.equal(getSeasonForDate(nairobiDate("2026-04-02")), null);
  });

  it("uses Africa/Nairobi midnight for activation and next refresh", () => {
    assert.equal(getSeasonForDate(new Date("2026-04-30T20:59:00Z")), null);
    assert.deepEqual(getSeasonForDate(new Date("2026-04-30T21:00:00Z")), { id: "kenya", title: "Labour Day" });
    assert.equal(getNextNairobiMidnight(new Date("2026-04-30T20:30:00Z")).toISOString(), "2026-04-30T21:00:00.000Z");
  });
});