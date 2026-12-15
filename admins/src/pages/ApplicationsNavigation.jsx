import { NavLink } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";

const links = [
  { to: "/applications", label: "Overview" },
  { to: "/applications/all", label: "All applications" },
  { to: "/applications/selection", label: "Selection" },
  { to: "/application-criteria", label: "Assessment criteria" },
  { to: "/application-cycles", label: "Application cycles" }
];

export function ApplicationsNavigation() {
  const { user } = useAuth();
  const visibleLinks = links.filter((link) => !["/applications/selection", "/application-criteria"].includes(link.to) || ["admin", "superAdmin"].includes(user?.role));
  return <nav aria-label="Fellowship applications" className="flex min-w-0 max-w-full gap-1 overflow-x-auto border-b border-bybs-border">
    {visibleLinks.map(({ to, label }) => <NavLink className={({ isActive }) => `inline-flex min-h-11 shrink-0 items-center border-b-2 px-3 text-sm font-semibold ${isActive ? "border-bybs-blue text-bybs-blue" : "border-transparent text-bybs-body hover:text-bybs-blue"}`} end={to === "/applications"} key={to} to={to}>{label}</NavLink>)}
  </nav>;
}
