import { forwardRef } from "react";
import type { OptimizedResume, Profile } from "@/lib/resume-types";

interface Props {
  profile: Profile;
  result: OptimizedResume;
}

function cleanDisplayUrl(url: string): string {
  if (!url) return "";
  return url.replace(/^https?:\/\//i, "").replace(/\/+$/, "").trim();
}

function ensureUrl(url: string): string {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return `https://${url}`;
}

export const ResumeDocument = forwardRef<HTMLDivElement, Props>(function ResumeDocument(
  { profile, result },
  ref,
) {
  const contactLine = [profile.location, profile.phone, profile.email]
    .filter(Boolean)
    .join(" • ");

  const cleanLinkedin = cleanDisplayUrl(profile.linkedin);
  const cleanPortfolio = cleanDisplayUrl(profile.portfolio);

  const certsToDisplay = result?.optimizedCertifications !== undefined
    ? result.optimizedCertifications
    : Array.isArray(profile.certifications)
    ? profile.certifications
    : typeof profile.certifications === "string" && profile.certifications.trim()
    ? profile.certifications.split("\n").map((line) => ({ name: line.trim(), issuer: "", issueDate: "", description: "" }))
    : [];

  const validCerts = Array.isArray(certsToDisplay)
    ? certsToDisplay.filter((c) => (c.name && c.name.trim()) || (c.description && c.description.trim()))
    : [];

  return (
    <div ref={ref} className="resume-doc">
      <header>
        <h1>{profile.name || "Seu Nome"}</h1>
        {contactLine && <p>{contactLine}</p>}
        {(cleanLinkedin || cleanPortfolio) && (
          <p className="links-row">
            {cleanLinkedin && (
              <a href={ensureUrl(profile.linkedin)} target="_blank" rel="noopener noreferrer">
                {cleanLinkedin}
              </a>
            )}
            {cleanLinkedin && cleanPortfolio && <span> • </span>}
            {cleanPortfolio && (
              <a href={ensureUrl(profile.portfolio)} target="_blank" rel="noopener noreferrer">
                {cleanPortfolio}
              </a>
            )}
          </p>
        )}
      </header>

      {result?.optimizedSummary && (
        <>
          <h2>Resumo Profissional</h2>
          <p>{result.optimizedSummary}</p>
        </>
      )}

      {Array.isArray(result?.optimizedExperiences) && result.optimizedExperiences.length > 0 && (
        <>
          <h2>Experiência Profissional</h2>
          {result.optimizedExperiences.map((exp, i) => (
            <div key={i} style={{ marginBottom: 12 }}>
              <h3>
                {exp.role}
                {exp.company ? ` — ${exp.company}` : ""}
              </h3>
              {exp.period && (
                <p style={{ margin: 0, fontStyle: "italic", fontSize: "10pt" }}>{exp.period}</p>
              )}
              {Array.isArray(exp.bullets) && (
                <ul>
                  {exp.bullets.map((b, j) => {
                    const clean = b.replace(/^[\s•*-]+/, "").replace(/^[.\s]+/, "").trim();
                    if (!clean) return null;
                    return <li key={j}>{clean}</li>;
                  })}
                </ul>
              )}
            </div>
          ))}
        </>
      )}

      {((Array.isArray(profile.education) && profile.education.length > 0) || (typeof profile.education === "string" && profile.education.trim())) && (
        <>
          <h2>Formação Acadêmica</h2>
          {Array.isArray(profile.education)
            ? profile.education.map((edu, i) => {
                const title = [edu.degree, edu.fieldOfStudy].filter(Boolean).join(", ");
                const header = [title, edu.institution].filter(Boolean).join(" — ");
                return (
                  <div key={i} style={{ marginBottom: 6 }}>
                    <p style={{ margin: 0, fontWeight: "bold" }}>{header || "Formação"}</p>
                    {edu.period && (
                      <p style={{ margin: 0, fontStyle: "italic", fontSize: "10pt" }}>{edu.period}</p>
                    )}
                  </div>
                );
              })
            : profile.education.split("\n").map((line, i) => (
                <p key={i} style={{ margin: "2px 0" }}>
                  {line}
                </p>
              ))}
        </>
      )}

      {validCerts.length > 0 && (
        <>
          <h2>Certificações</h2>
          {validCerts.map((cert, i) => {
            const restParts = [cert.issuer, cert.workload].filter(Boolean).join(" — ");
            const restWithDate = [restParts, cert.issueDate ? `(${cert.issueDate})` : ""].filter(Boolean).join(" ");
            return (
              <div key={i} style={{ marginBottom: 4 }}>
                <p style={{ margin: 0 }}>
                  <span style={{ fontWeight: "bold" }}>{cert.name || "Certificação"}</span>
                  {restWithDate && <span> — {restWithDate}</span>}
                </p>
                {cert.description && (
                  <p style={{ margin: "1px 0 0 0", fontSize: "10pt" }}>{cert.description}</p>
                )}
              </div>
            );
          })}
        </>
      )}

      {Array.isArray(profile.languages) && profile.languages.filter((l) => l.language || l.level).length > 0 && (
        <>
          <h2>Idiomas</h2>
          {profile.languages
            .filter((l) => l.language || l.level)
            .map((lang, i) => {
              const line = [lang.language, lang.level].filter(Boolean).join(" — ");
              return (
                <p key={i} style={{ margin: "2px 0" }}>{line}</p>
              );
            })}
        </>
      )}

      {Array.isArray(result?.prioritizedSkills) && result.prioritizedSkills.length > 0 && (
        <>
          <h2>Competências</h2>
          <p>{result.prioritizedSkills.join(" • ")}</p>
        </>
      )}
    </div>
  );
});
