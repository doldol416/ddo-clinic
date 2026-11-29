import { describe, expect, test } from "vitest";
import { ageLabel, fitWithin, fullName, searchWords, validatePatient } from "@/lib/patients/patient";

const today = new Date("2026-11-29T10:00:00+08:00");

describe("ageLabel", () => {
  test("adults in years", () => expect(ageLabel("1990-11-30", today)).toBe("35 y/o"));
  test("birthday today counts", () => expect(ageLabel("1990-11-29", today)).toBe("36 y/o"));
  test("babies under 1 in months", () => expect(ageLabel("2026-03-15", today)).toBe("8 mo"));
  test("newborn under a month", () => expect(ageLabel("2026-11-20", today)).toBe("0 mo"));
  test("missing birthday", () => expect(ageLabel(null, today)).toBe(""));
});

describe("fullName", () => {
  test("last, first, middle initial, suffix", () =>
    expect(fullName({ last_name: "Dela Cruz", first_name: "Juan", middle_name: "Santos", suffix: "Jr." })).toBe(
      "Dela Cruz, Juan S. Jr.",
    ));
  test("no middle name or suffix", () =>
    expect(fullName({ last_name: "Reyes", first_name: "Ana", middle_name: null, suffix: "" })).toBe("Reyes, Ana"));
});

describe("searchWords", () => {
  test("lower-cases, trims and splits on spaces and commas", () =>
    expect(searchWords("  Dela CRUZ,  juan ")).toEqual(["dela", "cruz", "juan"]));
  test("empty search", () => expect(searchWords("   ")).toEqual([]));
  test("drops characters that would break the database filter", () =>
    expect(searchWords("ana%(),*")).toEqual(["ana"]));
  test("at most 5 words", () => expect(searchWords("a b c d e f g")).toHaveLength(5));
});

describe("validatePatient", () => {
  const ok = { last_name: "Reyes", first_name: "Ana", sex: "Female", birthdate: "1990-01-01" };
  test("a valid patient has no errors", () => expect(validatePatient(ok, today)).toEqual({}));
  test("required fields", () =>
    expect(validatePatient({ last_name: " ", first_name: "", sex: "", birthdate: "" }, today)).toEqual({
      last_name: "Type the last name.",
      first_name: "Type the first name.",
      sex: "Choose male or female.",
      birthdate: "Enter the birthday.",
    }));
  test("birthday in the future", () =>
    expect(validatePatient({ ...ok, birthdate: "2027-01-01" }, today).birthdate).toBe(
      "The birthday can't be in the future.",
    ));
  test("birthday more than 120 years ago", () =>
    expect(validatePatient({ ...ok, birthdate: "1900-01-01" }, today).birthdate).toBe("Check the birth year."));
});

describe("fitWithin (photo resize)", () => {
  test("shrinks a large landscape photo to 800 wide", () => expect(fitWithin(4000, 3000, 800)).toEqual({ width: 800, height: 600 }));
  test("shrinks a portrait photo to 800 tall", () => expect(fitWithin(3000, 4000, 800)).toEqual({ width: 600, height: 800 }));
  test("leaves small photos alone", () => expect(fitWithin(640, 480, 800)).toEqual({ width: 640, height: 480 }));
});
