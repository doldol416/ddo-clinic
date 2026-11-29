// "Printed on" text for printouts (Manila time).
export function printedNow(): string {
  return new Date().toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" });
}
