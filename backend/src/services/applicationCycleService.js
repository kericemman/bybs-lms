export function effectiveApplicationStatus(cycle, now = new Date()) {
  if (cycle.publicationStatus === "archived") return "archived";
  if (cycle.publicationStatus !== "published") return "draft";
  if (cycle.applicationStatus === "closed") return "closed";

  const currentTime = new Date(now).getTime();
  if (currentTime < new Date(cycle.applicationsOpenAt).getTime()) return "upcoming";
  if (currentTime >= new Date(cycle.applicationsCloseAt).getTime()) return "closed";
  return "open";
}

export function publicApplicationCycle(cycle, now = new Date()) {
  return {
    slug: cycle.slug,
    name: cycle.name,
    cohortName: cycle.cohort?.title || "BYBS Fellowship",
    description: cycle.description,
    applicationsOpenAt: cycle.applicationsOpenAt,
    applicationsCloseAt: cycle.applicationsCloseAt,
    fellowshipStartAt: cycle.fellowshipStartAt,
    fellowshipEndAt: cycle.fellowshipEndAt,
    sessionSchedule: cycle.sessionSchedule,
    timezone: cycle.timezone,
    eligibilityInfo: cycle.eligibilityInfo,
    status: effectiveApplicationStatus(cycle, now)
  };
}
