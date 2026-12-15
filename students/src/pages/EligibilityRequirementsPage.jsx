import { ArrowLeft, ArrowRight, BookOpenCheck } from "lucide-react";
import { Button, PublicPageLoader, SafeHtml } from "@bybs/shared";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { studentApi } from "../services/api.js";

export function EligibilityRequirementsPage() {
  const { slug } = useParams();
  const [cycle, setCycle] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let isCurrent = true;
    setIsLoading(true);
    setError("");
    studentApi.getPublicApplicationCycle(slug)
      .then((response) => {
        if (isCurrent) setCycle(response.data);
      })
      .catch((requestError) => {
        if (isCurrent) setError(requestError.message || "This fellowship information is unavailable.");
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => { isCurrent = false; };
  }, [slug]);

  if (isLoading) return <PublicPageLoader label="Loading eligibility requirements..." />;

  return (
    <div className="flex min-h-screen flex-col bg-bybs-page text-bybs-text">
      <header className="border-b border-bybs-border bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link aria-label="Build Your Best Self home" className="flex min-w-0 items-center gap-3" to="/">
            <img alt="" className="h-10 w-10 shrink-0 object-contain" src="/assets/Logo1.png" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-extrabold text-bybs-navy">Build Your Best Self</span>
              <span className="block text-xs text-bybs-muted">Inspire. Heal. Evolve.</span>
            </span>
          </Link>
          <Link className="inline-flex min-h-11 shrink-0 items-center gap-2 text-sm font-semibold text-bybs-blue hover:text-bybs-blueHover" to="/#fellowship">
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            <span className="hidden sm:inline">Back to fellowship</span>
            <span className="sm:hidden">Back</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
        {error ? (
          <section aria-labelledby="eligibility-error-title" className="max-w-2xl border-l-4 border-bybs-rose bg-white p-5 sm:p-7">
            <h1 className="text-xl font-bold text-bybs-navy" id="eligibility-error-title">Eligibility requirements unavailable</h1>
            <p className="mt-3 text-sm leading-6 text-bybs-body">{error}</p>
            <Button as="a" className="mt-5" href="/#fellowship" icon={ArrowLeft} variant="secondary">Return to fellowship</Button>
          </section>
        ) : (
          <article className="max-w-3xl">
            <p className="inline-flex items-center gap-2 text-sm font-bold uppercase text-bybs-rose">
              <BookOpenCheck aria-hidden="true" className="h-4 w-4" />
              Fellowship eligibility
            </p>
            <h1 className="mt-3 break-words font-display text-3xl font-semibold leading-tight text-bybs-navy sm:text-4xl">{cycle?.name}</h1>
            <p className="mt-2 text-sm font-semibold text-bybs-blue">{cycle?.cohortName}</p>

            <section aria-labelledby="requirements-title" className="mt-8 border-t border-bybs-border pt-6">
              <h2 className="text-xl font-bold text-bybs-navy" id="requirements-title">Eligibility requirements</h2>
              {cycle?.eligibilityInfo ? (
                <SafeHtml
                  className="mt-4 text-sm leading-7 text-bybs-body [&_a]:font-semibold [&_a]:text-bybs-blue [&_a]:underline [&_blockquote]:border-l-4 [&_blockquote]:border-bybs-rose [&_blockquote]:pl-4 [&_h2]:mt-5 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-bybs-navy [&_h3]:mt-4 [&_h3]:font-semibold [&_h3]:text-bybs-blue [&_ol]:ml-5 [&_ol]:list-decimal [&_ol]:space-y-2 [&_p]:my-3 [&_ul]:ml-5 [&_ul]:list-disc [&_ul]:space-y-2"
                  html={cycle.eligibilityInfo}
                />
              ) : (
                <p className="mt-4 text-sm leading-6 text-bybs-muted">Eligibility requirements have not been published for this fellowship yet.</p>
              )}
            </section>

            {cycle?.status === "open" ? (
              <Button as="a" className="mt-8" href={`/apply/${encodeURIComponent(cycle.slug)}`} icon={ArrowRight}>Start application</Button>
            ) : null}
          </article>
        )}
      </main>

      <footer className="border-t border-bybs-border bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-bybs-muted sm:px-6">
          <span>© {new Date().getFullYear()} Build Your Best Self</span>
          <span>Designed and maintained by TDAG.</span>
        </div>
      </footer>
    </div>
  );
}
