import { PublicGatewayPage } from "@bybs/shared";
import { useEffect, useState } from "react";
import { studentApi } from "../services/api.js";

function loginUrl(baseUrl, fallbackPath = "/login") {
  if (!baseUrl) return fallbackPath;
  return `${baseUrl.replace(/\/$/, "")}/login`;
}

const studentLoginUrl = import.meta.env.VITE_STUDENT_LOGIN_URL || "/login";
const mentorLoginUrl = import.meta.env.VITE_MENTOR_LOGIN_URL || loginUrl(import.meta.env.VITE_MENTOR_URL, "http://localhost:5174/login");
const mainWebsiteUrl = import.meta.env.VITE_MAIN_WEBSITE_URL || "https://buildyourbestself.org";
const fellowshipUrl = import.meta.env.VITE_FELLOWSHIP_URL || `${mainWebsiteUrl.replace(/\/$/, "")}/programs/fellowship/`;

export function PublicPage() {
  const [applicationState, setApplicationState] = useState("loading");
  const [applicationCycles, setApplicationCycles] = useState([]);

  useEffect(() => {
    let isCurrent = true;
    studentApi.listPublicApplicationCycles()
      .then((response) => {
        if (!isCurrent) return;
        const cycles = Array.isArray(response.data) ? response.data : [];
        setApplicationCycles(cycles);
        setApplicationState(cycles.length ? "available" : "none");
      })
      .catch(() => {
        if (isCurrent) setApplicationState("unavailable");
      });

    return () => { isCurrent = false; };
  }, []);

  return (
    <PublicGatewayPage
      applicationCycles={applicationCycles}
      applicationState={applicationState}
      fellowshipUrl={fellowshipUrl}
      mainWebsiteUrl={mainWebsiteUrl}
      mentorLoginUrl={mentorLoginUrl}
      studentLoginUrl={studentLoginUrl}
    />
  );
}
