import { describe, expect, test } from "vitest";
import { doctorLine, rxLine, searchIcd, isIcdCode } from "@/lib/consult/consult";

describe("rxLine", () => {
  test("generic first, brand optional, strength, form, quantity, sig", () =>
    expect(
      rxLine({ generic: "Paracetamol", brand: "Biogesic", strength: "500 mg", form: "tablet", quantity: "20", sig: "1 tab every 4 hours as needed for fever" }),
    ).toEqual({ title: "Paracetamol (Biogesic) 500 mg tablet", quantity: "#20", sig: "Sig: 1 tab every 4 hours as needed for fever" }));
  test("no brand, no quantity", () =>
    expect(rxLine({ generic: "Amoxicillin", brand: "", strength: "500 mg", form: "capsule", quantity: "", sig: "1 cap 3x a day for 7 days" }).title).toBe(
      "Amoxicillin 500 mg capsule",
    ));
});

describe("doctorLine", () => {
  test("name in capitals with MD", () => expect(doctorLine("Dale U. Ocampo")).toBe("DALE U. OCAMPO, MD"));
  test("does not add MD twice", () => expect(doctorLine("Krizza Mae Mavinta, MD")).toBe("KRIZZA MAE MAVINTA, MD"));
});

describe("searchIcd", () => {
  const list = [
    { code: "J06.9", name: "Acute upper respiratory infection, unspecified" },
    { code: "I10", name: "Essential (primary) hypertension" },
    { code: "J45.9", name: "Asthma, unspecified" },
  ];
  test("by code start", () => expect(searchIcd(list, "j4").map((x) => x.code)).toEqual(["J45.9"]));
  test("by words in any order", () => expect(searchIcd(list, "infection upper").map((x) => x.code)).toEqual(["J06.9"]));
  test("empty search shows all", () => expect(searchIcd(list, " ")).toHaveLength(3));
});

describe("isIcdCode", () => {
  test("valid codes", () => {
    expect(isIcdCode("J06.9")).toBe(true);
    expect(isIcdCode("A09")).toBe(true);
  });
  test("invalid codes", () => {
    expect(isIcdCode("j06")).toBe(false);
    expect(isIcdCode("06.9")).toBe(false);
  });
});
