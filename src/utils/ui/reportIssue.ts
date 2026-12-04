export function openReportIssue() {
  const url = new URL(window.location.href);
  url.searchParams.set("report-issue", "1");
  window.history.pushState(null, "", url);
}
