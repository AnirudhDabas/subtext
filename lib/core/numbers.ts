const small =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
    " ",
  );
const tens = "x x twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
function number(raw: string): number {
  const s = raw.trim();
  if (/^\d{1,5}(?:\.\d+)?$/.test(s)) return Number(s);
  const parts = s.split(/ +/);
  if (parts[1] === "hundred" && small.indexOf(parts[0]) > 0 && small.indexOf(parts[0]) < 10) {
    const rest = parts.slice(parts[2] === "and" ? 3 : 2).join(" ");
    const tail = rest ? number(rest) : 0;
    return tail < 100 ? small.indexOf(parts[0]) * 100 + tail : NaN;
  }
  if (small.includes(s)) return small.indexOf(s);
  const t = tens.indexOf(parts[0]),
    n = small.indexOf(parts[1]);
  if (t >= 2 && (parts.length === 1 || (parts.length === 2 && n > 0 && n < 10)))
    return 10 * t + (parts.length === 2 ? n : 0);
  return NaN;
}
export function parseQuantity(source: string, variant: string) {
  const sourceLabel = source.replace(/[.,!?;:]+$/, "");
  const s = sourceLabel
    .toLowerCase()
    .replace(/[’′]/g, "'")
    .replace(/[”″]/g, '"')
    .replace(/([a-z])-([a-z])/g, "$1 $2");
  let value = NaN,
    unit: "cm" | "kg" | "ratio" = "cm";
  if (variant === "height") {
    const cm = s.match(/^(.+?)\s*(?:cm|centimeters?)$/);
    const ft = s.match(/^(.+?)\s*(?:foot|feet|ft|')\s*(.*?)(?:\s*(?:inches|inch|in|"))?$/);
    if (cm) value = number(cm[1]);
    else if (ft) {
      const inches = ft[2] ? number(ft[2]) : 0,
        feet = number(ft[1]);
      if (inches < 12 && Number.isInteger(feet)) value = (feet * 12 + inches) * 2.54;
    }
    if (!(value >= 10 && value <= 500)) return;
  } else if (variant === "weight") {
    unit = "kg";
    const m = s.match(/^(.+?)\s*(kg|kilograms?|lbs?|pounds?)$/);
    if (m) value = number(m[1]) * (m[2][0] === "k" ? 1 : 0.45359237);
    if (!(value >= 0.1 && value <= 10000)) return;
  } else if (variant === "ratio") {
    unit = "ratio";
    const m = s.match(/^(.+?) (?:to (.+)|times)$/);
    if (m) value = number(m[1]) / (m[2] ? number(m[2]) : 1);
    if (!(value >= 0.01 && value <= 100)) return;
  } else return;
  return {
    value,
    unit,
    sourceLabel,
    displayLabel:
      unit === "ratio" ? String(+value.toFixed(2)) + "×" : String(+value.toFixed(1)) + " " + unit,
  };
}
