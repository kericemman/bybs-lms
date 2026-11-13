import { Award, Download, Eye, ShieldCheck, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button, Card, EmptyState, PageHeader, StatusBadge } from "@bybs/shared";
import { studentApi } from "../services/api.js";
import { formatDate } from "../utils/format.js";

function svgImage(svg = "") {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function CertificatesPage() {
  const [searchParams] = useSearchParams();
  const requestedCertificateId = searchParams.get("certificate") || "";
  const [certificates, setCertificates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState("");
  const [viewingId, setViewingId] = useState("");
  const [previewCertificateId, setPreviewCertificateId] = useState("");
  const [pdfUrl, setPdfUrl] = useState("");
  const [error, setError] = useState("");

  useEffect(() => () => {
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
  }, [pdfUrl]);

  useEffect(() => {
    studentApi.listCertificates()
      .then((response) => setCertificates(
        requestedCertificateId
          ? [...response.data].sort((left, right) => Number(right._id === requestedCertificateId) - Number(left._id === requestedCertificateId))
          : response.data
      ))
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, [requestedCertificateId]);

  async function downloadCertificate(certificate) {
    setDownloadingId(certificate._id);
    setError("");

    try {
      const blob = await studentApi.downloadCertificatePdf(certificate._id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${certificate.certificateNumber || "BYBS-certificate"}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (downloadError) {
      setError(downloadError.message || "Could not download the certificate PDF.");
    } finally {
      setDownloadingId("");
    }
  }

  async function viewCertificate(certificate) {
    setViewingId(certificate._id);
    setError("");

    try {
      const blob = await studentApi.downloadCertificatePdf(certificate._id);
      const nextUrl = URL.createObjectURL(blob);
      setPdfUrl((currentUrl) => {
        if (currentUrl) URL.revokeObjectURL(currentUrl);
        return nextUrl;
      });
      setPreviewCertificateId(certificate._id);
    } catch (viewError) {
      setError(viewError.message || "Could not open the certificate PDF.");
    } finally {
      setViewingId("");
    }
  }

  return (
    <div className="min-w-0 max-w-full overflow-x-hidden space-y-6">
      <PageHeader
        description="Download your verified BYBS completion certificate when admin has approved it."
        title="My certificates"
      />

      {error ? <p className="rounded-md bg-bybs-blush px-3 py-2 text-sm text-bybs-rose">{error}</p> : null}

      {loading ? (
        <Card>
          <p className="text-sm text-bybs-body">Loading certificates...</p>
        </Card>
      ) : null}

      {!loading && !certificates.length ? (
        <EmptyState
          description="Your certificate will appear here after an admin approves your graduation and issues the certificate."
          title="No certificate yet"
        />
      ) : null}

      <div className="grid gap-4 xl:grid-cols-2">
        {certificates.map((certificate) => (
          <Card className={requestedCertificateId === certificate._id ? "border-bybs-blue ring-2 ring-bybs-pale" : ""} key={certificate._id}>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="flex min-w-0 items-center gap-2">
                  <Award className="h-5 w-5 text-bybs-blue" />
                  <h2 className="break-words text-lg font-semibold text-bybs-navy">BYBS Certificate</h2>
                </div>
                <p className="mt-2 text-sm leading-6 text-bybs-body">
                  {certificate.greeting} Your verified certificate is ready to download and share.
                </p>
              </div>
              <StatusBadge status={certificate.status} />
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-center">
              <div className="min-w-0 space-y-3 text-sm text-bybs-body">
                <p className="break-words"><span className="font-medium text-bybs-navy">Certificate number:</span> {certificate.certificateNumber}</p>
                <p className="break-words"><span className="font-medium text-bybs-navy">Cohort:</span> {certificate.cohortTitleSnapshot || certificate.cohort?.title || "BYBS Program"}</p>
                <p><span className="font-medium text-bybs-navy">Issued:</span> {formatDate(certificate.issuedAt)}</p>
                <p className="break-words"><span className="font-medium text-bybs-navy">Verification:</span> {certificate.verificationCode}</p>
              </div>
              {certificate.qrCodeSvg ? (
                <div className="w-fit rounded-md border border-bybs-border bg-white p-3">
                  <img alt="Certificate verification QR code" className="h-32 w-32" src={svgImage(certificate.qrCodeSvg)} />
                </div>
              ) : null}
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              <Button disabled={viewingId === certificate._id} icon={Eye} onClick={() => viewCertificate(certificate)} type="button" variant="secondary">
                {viewingId === certificate._id ? "Opening..." : "View certificate"}
              </Button>
              <Button disabled={downloadingId === certificate._id} icon={Download} onClick={() => downloadCertificate(certificate)} type="button">
                {downloadingId === certificate._id ? "Preparing PDF..." : "Download PDF"}
              </Button>
              <Button as="a" href={certificate.verificationUrl} icon={ShieldCheck} rel="noreferrer" target="_blank" variant="secondary">
                Verify
              </Button>
            </div>
          </Card>
        ))}
      </div>

      {pdfUrl ? (
        <div aria-label="Certificate preview" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-6" role="dialog">
          <div className="flex h-[min(92vh,900px)] w-full max-w-6xl flex-col overflow-hidden rounded-md bg-white shadow-xl">
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-bybs-border px-4 py-3">
              <h2 className="font-semibold text-bybs-navy">Certificate preview</h2>
              <div className="flex items-center gap-2">
                <Button disabled={downloadingId === previewCertificateId} icon={Download} onClick={() => {
                  const certificate = certificates.find((item) => item._id === previewCertificateId);
                  if (certificate) downloadCertificate(certificate);
                }} size="sm" type="button" variant="secondary">Download</Button>
                <Button aria-label="Close certificate preview" icon={X} onClick={() => {
                  URL.revokeObjectURL(pdfUrl);
                  setPdfUrl("");
                  setPreviewCertificateId("");
                }} size="sm" type="button" variant="ghost" />
              </div>
            </div>
            <iframe className="min-h-0 w-full flex-1" src={pdfUrl} title="BYBS certificate PDF" />
          </div>
        </div>
      ) : null}
    </div>
  );
}
