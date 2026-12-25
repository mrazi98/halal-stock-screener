export function excludedBusinessFromProfile(
  sector: string,
  industry: string,
  name: string,
): string | null {
  const industryLc = industry.toLowerCase();
  const blob = `${sector} ${industry} ${name}`.toLowerCase();

  if (/\bbank/.test(industryLc) && !/food/.test(blob)) {
    return "conventional banking";
  }
  if (/insurance/.test(blob)) {
    return "conventional insurance";
  }
  if (/tobacco/.test(blob)) {
    return "tobacco";
  }
  if (
    (/brewers|distillers|wineries|alcoholic/.test(blob) || /beverages — alcoholic/.test(blob)) &&
    !/non-alcoholic|soft drink/.test(blob)
  ) {
    return "alcohol";
  }
  if (/gambling|casino/.test(blob)) {
    return "gambling";
  }
  if (/adult entertainment/.test(blob)) {
    return "adult entertainment";
  }
  if (/\bpork\b/.test(blob)) {
    return "pork";
  }
  if (/aerospace & defense|defense/.test(industryLc)) {
    return "weapons";
  }
  if (/asset management|capital markets|mortgage finance/.test(industryLc)) {
    return "interest-heavy finance";
  }
  if (/credit services/.test(industryLc) && !/visa|mastercard|paypal|pay pal/.test(blob)) {
    return "interest-heavy finance";
  }
  return null;
}
